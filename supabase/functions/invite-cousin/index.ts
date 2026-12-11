import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { generateSecureToken, hashToken } from "../_shared/crypto.ts";
import { renderInvitationEmail, sendBrandedEmail } from "../_shared/email.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const appUrl = Deno.env.get("APP_URL") || "http://localhost:3000";

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing authorization header" }, 401);
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: callerProfile } = await adminClient
      .from("profiles")
      .select("id, display_name, role, status")
      .eq("id", userData.user.id)
      .single();

    if (!callerProfile || callerProfile.status !== "active" || !["admin", "super_admin"].includes(callerProfile.role)) {
      return jsonResponse({ error: "Forbidden: administrator access required" }, 403);
    }

    const body = await req.json();
    const action = body.action || "create";

    if (action === "revoke") {
      const invitationId = body.invitationId;
      if (!invitationId) return jsonResponse({ error: "invitationId is required" }, 400);

      const { error } = await adminClient
        .from("invitations")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", invitationId)
        .is("accepted_at", null);

      if (error) return jsonResponse({ error: error.message }, 400);

      await adminClient.from("activity_logs").insert({
        actor_id: callerProfile.id,
        action: "invitation_revoked",
        entity_type: "invitation",
        entity_id: invitationId,
      });

      return jsonResponse({ success: true });
    }

    if (action === "resend") {
      const invitationId = body.invitationId;
      const expiresHours = Math.min(Math.max(Number(body.expiresHours) || 48, 1), 168);
      if (!invitationId) return jsonResponse({ error: "invitationId is required" }, 400);

      const { data: existing } = await adminClient
        .from("invitations")
        .select("id, email, invited_name, accepted_at, revoked_at")
        .eq("id", invitationId)
        .single();

      if (!existing) return jsonResponse({ error: "Invitation not found" }, 404);
      if (existing.accepted_at) return jsonResponse({ error: "Invitation already accepted" }, 400);

      const rawToken = generateSecureToken(32);
      const tokenHash = await hashToken(rawToken);
      const expiresAt = new Date(Date.now() + expiresHours * 3600 * 1000).toISOString();

      const { error: updateErr } = await adminClient
        .from("invitations")
        .update({ token_hash: tokenHash, expires_at: expiresAt, revoked_at: null })
        .eq("id", invitationId);

      if (updateErr) return jsonResponse({ error: updateErr.message }, 400);

      const acceptUrl = `${appUrl}/invite/accept?token=${rawToken}`;
      const emailResult = await sendBrandedEmail({
        to: existing.email,
        subject: "Your Cousins Forever ❤️ Invitation (Resent)",
        html: renderInvitationEmail({
          invitedName: existing.invited_name,
          inviterName: callerProfile.display_name,
          acceptUrl,
          expiresHours,
        }),
      });

      await adminClient.from("activity_logs").insert({
        actor_id: callerProfile.id,
        action: "invitation_resent",
        entity_type: "invitation",
        entity_id: invitationId,
      });

      return jsonResponse({
        success: true,
        emailSent: emailResult.sent,
        emailError: emailResult.error,
        acceptUrl,
        expiresAt,
      });
    }

    // Default: create invitation
    const email = String(body.email || "").trim().toLowerCase();
    const invitedName = String(body.invitedName || "").trim();
    const requestedRole = body.role === "admin" && callerProfile.role === "super_admin" ? "admin" : "cousin_member";
    const expiresHours = Math.min(Math.max(Number(body.expiresHours) || 48, 1), 168);

    if (!email || !email.includes("@")) {
      return jsonResponse({ error: "Valid email address is required" }, 400);
    }
    if (!invitedName) {
      return jsonResponse({ error: "Cousin name is required" }, 400);
    }

    // Prevent inviting an email that already has an account
    const { data: usersList } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
    const existingUser = usersList?.users?.find((u) => u.email?.toLowerCase() === email);
    if (existingUser) {
      return jsonResponse({ error: "A family member with this email is already registered." }, 409);
    }

    // Revoke any old unaccepted invitations for the same email so only the latest token works
    await adminClient
      .from("invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("email", email)
      .is("accepted_at", null)
      .is("revoked_at", null);

    const rawToken = generateSecureToken(32);
    const tokenHash = await hashToken(rawToken);
    const expiresAt = new Date(Date.now() + expiresHours * 3600 * 1000).toISOString();

    const { data: created, error: insertErr } = await adminClient
      .from("invitations")
      .insert({
        email,
        invited_name: invitedName,
        token_hash: tokenHash,
        role: requestedRole,
        invited_by: callerProfile.id,
        expires_at: expiresAt,
      })
      .select("id, email, invited_name, role, expires_at, created_at")
      .single();

    if (insertErr) {
      return jsonResponse({ error: insertErr.message }, 400);
    }

    const acceptUrl = `${appUrl}/invite/accept?token=${rawToken}`;
    const emailResult = await sendBrandedEmail({
      to: email,
      subject: `${callerProfile.display_name} invited you to Cousins Forever ❤️`,
      html: renderInvitationEmail({
        invitedName,
        inviterName: callerProfile.display_name,
        acceptUrl,
        expiresHours,
      }),
    });

    await adminClient.from("activity_logs").insert({
      actor_id: callerProfile.id,
      action: "invitation_created",
      entity_type: "invitation",
      entity_id: created.id,
      metadata: { email, invitedName, role: requestedRole },
    });

    return jsonResponse({
      invitation: created,
      emailSent: emailResult.sent,
      emailError: emailResult.error,
      acceptUrl,
    });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
