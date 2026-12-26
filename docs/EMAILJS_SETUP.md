# CloudNest AI email setup

In EmailJS connect your sending service and enable Server-side API access in Account security. Copy service ID, public and private keys into backend/.env only. Create the three HTML templates below. Use **{{to_email}}** as To Email, your verified service identity as From, and the heading as the fixed subject. Save each template ID under its listed variable. Set SUPPORT_EMAIL to a monitored inbox, EMAIL_DRIVER=emailjs and CLIENT_URL to the trusted frontend origin (HTTPS in production). Disable link rewriting and tracking. Restart with npm run dev from the root after following [Windows setup](SETUP_WINDOWS.md).

## Verify your CloudNest AI email

EMAILJS_VERIFY_TEMPLATE_ID

```html
<div style="max-width:520px;margin:auto;background:#111827;color:#f8fafc;padding:24px;border-radius:16px;font:16px/1.6 Arial">
<strong style="color:#a78bfa">☁ CloudNest AI</strong>
<h2>Verify your CloudNest AI email</h2>
<p>This link expires in {{expires_minutes}} minutes.</p>
<a style="display:inline-block;background:#7c3aed;color:white;padding:12px 18px;border-radius:10px" href="{{verification_url}}">Verify email</a>
<p style="overflow-wrap:anywhere">Or copy this URL into your browser<br>{{verification_url}}</p>
<p>If you didn't request this account, ignore this email.</p>
</div>
```

## Reset your CloudNest AI password

EMAILJS_RESET_TEMPLATE_ID

```html
<div style="max-width:520px;margin:auto;background:#111827;color:#f8fafc;padding:24px;border-radius:16px;font:16px/1.6 Arial">
<strong style="color:#a78bfa">☁ CloudNest AI</strong>
<h2>Reset your CloudNest AI password</h2>
<p>This link expires in {{expires_minutes}} minutes.</p>
<a style="display:inline-block;background:#7c3aed;color:white;padding:12px 18px;border-radius:10px" href="{{reset_url}}">Reset password</a>
<p style="overflow-wrap:anywhere">Or copy this URL into your browser<br>{{reset_url}}</p>
<p>If you didn't request this reset, ignore this email.</p>
</div>
```

## Your CloudNest AI password changed

EMAILJS_PASSWORD_CHANGED_TEMPLATE_ID

```html
<div style="max-width:520px;margin:auto;background:#111827;color:#f8fafc;padding:24px;border-radius:16px;font:16px/1.6 Arial">
<strong style="color:#a78bfa">☁ CloudNest AI</strong>
<h2>Your CloudNest AI password changed</h2>
<p>Your password changed at {{changed_at}}. If you don't recognize this change, reset your password and immediately contact {{support_email}}.</p>
</div>
```

## Delivery check

Use only a developer-owned inbox. Register, open the received link and explicitly verify. Sign in, request a reset, follow the link, submit a different password and check the change notice. Check that the old session is signed out. Test mode uses a process-local mailbox with no HTTP reader. It sends no email. On failure check server-side access, template mapping and quotas. Request a new link after cooldown. Restarting the process loses queued work. Expired pending accounts can request a fresh verification, then use password recovery to establish a new password. Never share action URLs.

See [EmailJS Node SDK](https://www.emailjs.com/docs/examples/nodejs/) and [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).