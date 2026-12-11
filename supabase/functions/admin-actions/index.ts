import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { renderAnnouncementEmail, sendBrandedEmail } from "../_shared/email.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const appUrl = Deno.env.get("APP_URL") || "http://localhost:3000";
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    const action = body.action;

    // One-time Super Admin bootstrap when 0 profiles exist
    if (action === "bootstrap_super_admin") {
      const bootstrapSecret = Deno.env.get("BOOTSTRAP_SECRET");
      if (!bootstrapSecret || body.bootstrapSecret !== bootstrapSecret) {
        return jsonResponse({ error: "Invalid bootstrap secret" }, 403);
      }

      const { count } = await adminClient
        .from("profiles")
        .select("id", { count: "exact", head: true });

      if ((count ?? 0) > 0) {
        return jsonResponse({ error: "Bootstrap disabled: members already exist." }, 409);
      }

      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const fullName = String(body.fullName || "").trim();

      if (!email || password.length < 8 || !fullName) {
        return jsonResponse({ error: "Valid email, 8+ char password, and fullName are required." }, 400);
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, display_name: fullName },
        app_metadata: { role: "super_admin" },
      });

      if (createErr || !created.user) {
        return jsonResponse({ error: createErr?.message || "Failed to create super admin" }, 400);
      }

      await adminClient.from("profiles").insert({
        id: created.user.id,
        full_name: fullName,
        display_name: fullName,
        role: "super_admin",
        status: "active",
      });

      return jsonResponse({ success: true, userId: created.user.id });
    }

    // All other actions require authenticated admin/super_admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse({ error: "Missing authorization header" }, 401);

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await callerClient.auth.getUser();
    if (!userData.user) return jsonResponse({ error: "Unauthorized" }, 401);

    const { data: caller } = await adminClient
      .from("profiles")
      .select("id, role, status")
      .eq("id", userData.user.id)
      .single();

    if (!caller || caller.status !== "active" || !["admin", "super_admin"].includes(caller.role)) {
      return jsonResponse({ error: "Forbidden" }, 403);
    }

    if (action === "list_members_with_email") {
      const [{ data: profiles }, { data: authUsers }] = await Promise.all([
        adminClient.from("profiles").select("*").order("created_at", { ascending: false }),
        adminClient.auth.admin.listUsers({ perPage: 1000 }),
      ]);

      const emailMap = new Map<string, { email: string; last_sign_in_at: string | null; email_confirmed_at: string | null }>();
      for (const u of authUsers?.users || []) {
        emailMap.set(u.id, {
          email: u.email || "",
          last_sign_in_at: u.last_sign_in_at || null,
          email_confirmed_at: u.email_confirmed_at || null,
        });
      }

      const enriched = (profiles || []).map((p) => ({
        ...p,
        email: emailMap.get(p.id)?.email || "",
        last_sign_in_at: emailMap.get(p.id)?.last_sign_in_at || null,
        email_confirmed_at: emailMap.get(p.id)?.email_confirmed_at || null,
      }));

      return jsonResponse({ members: enriched });
    }

    if (action === "suspend_member" || action === "restore_member") {
      const targetId = body.targetId;
      if (!targetId || targetId === caller.id) {
        return jsonResponse({ error: "Invalid target member" }, 400);
      }

      const { data: target } = await adminClient.from("profiles").select("role").eq("id", targetId).single();
      if (!target) return jsonResponse({ error: "Member not found" }, 404);
      if (target.role === "super_admin" && caller.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admins can manage Super Admins" }, 403);
      }
      if (target.role === "admin" && caller.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admins can manage Admins" }, 403);
      }

      const suspending = action === "suspend_member";
      await adminClient
        .from("profiles")
        .update({ status: suspending ? "suspended" : "active" })
        .eq("id", targetId);

      await adminClient.auth.admin.updateUserById(targetId, {
        ban_duration: suspending ? "876000h" : "none",
      });

      if (suspending) {
        await adminClient.auth.admin.signOut(targetId, "global");
      }

      await adminClient.from("activity_logs").insert({
        actor_id: caller.id,
        action: suspending ? "member_suspended" : "member_restored",
        entity_type: "profile",
        entity_id: targetId,
      });

      return jsonResponse({ success: true });
    }

    if (action === "change_role") {
      if (caller.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admins can change member roles" }, 403);
      }
      const targetId = body.targetId;
      const newRole = body.role;
      if (!targetId || !["super_admin", "admin", "cousin_member"].includes(newRole)) {
        return jsonResponse({ error: "Invalid target or role" }, 400);
      }
      if (targetId === caller.id && newRole !== "super_admin") {
        return jsonResponse({ error: "Super Admin cannot demote themselves" }, 400);
      }

      await adminClient.from("profiles").update({ role: newRole }).eq("id", targetId);
      await adminClient.auth.admin.updateUserById(targetId, { app_metadata: { role: newRole } });

      await adminClient.from("activity_logs").insert({
        actor_id: caller.id,
        action: "member_role_changed",
        entity_type: "profile",
        entity_id: targetId,
        metadata: { role: newRole },
      });

      return jsonResponse({ success: true });
    }

    if (action === "broadcast_announcement") {
      const { title, body: messageBody, category } = body;
      const { data: authUsers } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
      const { data: activeProfiles } = await adminClient
        .from("profiles")
        .select("id")
        .eq("status", "active");

      const activeIds = new Set((activeProfiles || []).map((p) => p.id));
      const emails = (authUsers?.users || [])
        .filter((u) => activeIds.has(u.id) && u.email)
        .map((u) => u.email!);

      if (emails.length === 0) {
        return jsonResponse({ sent: false, error: "No active member emails found" });
      }

      const res = await sendBrandedEmail({
        to: emails,
        subject: `Cousins Forever ❤️: ${title}`,
        html: renderAnnouncementEmail({ title, body: messageBody, category: category || "update", appUrl }),
      });

      return jsonResponse(res);
    }

    return jsonResponse({ error: "Unknown action" }, 400);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
