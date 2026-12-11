import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { hashToken } from "../_shared/crypto.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const appUrl = Deno.env.get("APP_URL") || "http://localhost:3000";
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    const token = String(body.token || "").trim();
    const password = String(body.password || "");
    const fullName = String(body.fullName || "").trim();
    const displayName = String(body.displayName || "").trim() || fullName;
    const birthday = body.birthday ? String(body.birthday) : null;
    const emailInput = String(body.email || "").trim().toLowerCase();

    if (!token || token.length < 32) {
      return jsonResponse({ error: "Invalid invitation token." }, 400);
    }
    if (password.length < 8) {
      return jsonResponse({ error: "Password must be at least 8 characters." }, 400);
    }
    if (!fullName) {
      return jsonResponse({ error: "Full name is required." }, 400);
    }

    const tokenHash = await hashToken(token);
    const { data: invitation, error: invErr } = await adminClient
      .from("invitations")
      .select("id, email, invited_name, role, expires_at, accepted_at, revoked_at")
      .eq("token_hash", tokenHash)
      .single();

    if (invErr || !invitation) {
      return jsonResponse({ error: "Invitation not found." }, 404);
    }
    if (invitation.revoked_at) {
      return jsonResponse({ error: "This invitation was revoked." }, 410);
    }
    if (invitation.accepted_at) {
      return jsonResponse({ error: "This invitation has already been used." }, 410);
    }
    if (new Date(invitation.expires_at).getTime() <= Date.now()) {
      return jsonResponse({ error: "This invitation has expired." }, 410);
    }
    if (emailInput && emailInput !== invitation.email.toLowerCase()) {
      return jsonResponse({ error: "Email address does not match the invitation." }, 403);
    }

    // Atomically claim invitation before creating user to prevent race/replay
    const nowIso = new Date().toISOString();
    const { data: claimed, error: claimErr } = await adminClient
      .from("invitations")
      .update({ accepted_at: nowIso })
      .eq("id", invitation.id)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .select("id")
      .single();

    if (claimErr || !claimed) {
      return jsonResponse({ error: "Invitation could not be claimed (may already be used)." }, 409);
    }

    // Create auth user with email verification required (email_confirm: false)
    const { data: createdUser, error: createErr } = await adminClient.auth.admin.createUser({
      email: invitation.email,
      password,
      email_confirm: false,
      user_metadata: {
        full_name: fullName,
        display_name: displayName,
      },
      app_metadata: {
        role: invitation.role,
      },
    });

    if (createErr || !createdUser.user) {
      // Roll back invitation claim if user creation failed
      await adminClient.from("invitations").update({ accepted_at: null }).eq("id", invitation.id);
      return jsonResponse({ error: createErr?.message || "Failed to create account." }, 400);
    }

    const userId = createdUser.user.id;

    // Create profile
    const { error: profileErr } = await adminClient.from("profiles").insert({
      id: userId,
      full_name: fullName,
      display_name: displayName,
      role: invitation.role,
      status: "active",
      birthday,
    });

    if (profileErr) {
      await adminClient.auth.admin.deleteUser(userId);
      await adminClient.from("invitations").update({ accepted_at: null }).eq("id", invitation.id);
      return jsonResponse({ error: profileErr.message }, 400);
    }

    // Record accepted_by
    await adminClient
      .from("invitations")
      .update({ accepted_by: userId })
      .eq("id", invitation.id);

    // Trigger Supabase email verification email
    await adminClient.auth.resend({
      type: "signup",
      email: invitation.email,
      options: { emailRedirectTo: `${appUrl}/login?verified=true` },
    });

    await adminClient.from("activity_logs").insert({
      actor_id: userId,
      action: "invitation_accepted",
      entity_type: "profile",
      entity_id: userId,
      metadata: { role: invitation.role },
    });

    return jsonResponse({
      success: true,
      email: invitation.email,
      requiresEmailVerification: true,
      message: "Account created! Please check your email to verify your address before logging in.",
    });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
