import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { hashToken, maskEmail } from "../_shared/crypto.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { token } = await req.json();
    if (!token || typeof token !== "string" || token.length < 32) {
      return jsonResponse({ valid: false, reason: "Invalid invitation token." }, 400);
    }

    const tokenHash = await hashToken(token.trim());
    const { data: invitation, error } = await adminClient
      .from("invitations")
      .select("id, email, invited_name, role, expires_at, accepted_at, revoked_at")
      .eq("token_hash", tokenHash)
      .single();

    if (error || !invitation) {
      return jsonResponse({ valid: false, reason: "Invitation not found or invalid." }, 404);
    }
    if (invitation.revoked_at) {
      return jsonResponse({ valid: false, reason: "This invitation has been revoked." }, 410);
    }
    if (invitation.accepted_at) {
      return jsonResponse({ valid: false, reason: "This invitation has already been accepted." }, 410);
    }
    if (new Date(invitation.expires_at).getTime() <= Date.now()) {
      return jsonResponse({ valid: false, reason: "This invitation has expired." }, 410);
    }

    return jsonResponse({
      valid: true,
      invitedName: invitation.invited_name,
      maskedEmail: maskEmail(invitation.email),
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expires_at,
    });
  } catch (err) {
    return jsonResponse({ valid: false, reason: err instanceof Error ? err.message : "Validation error" }, 500);
  }
});
