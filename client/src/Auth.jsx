import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { Eye, EyeOff, Check, Circle } from "lucide-react";
import { forms, rules } from "../../backend/shared/validation/account";
import { api, pendingInvite } from "./api";
import { Brand, Button } from "./ui";
const titles = {
  register: "Create account",
  login: "Log in",
  "reset-password": "Reset password",
  "forgot-password": "Send OTP",
  "verify-reset-otp": "Verify OTP",
  "change-password": "Change password",
};
export default function Auth({ mode: initial, refresh }) {
  const [linkedCode] = useState(() =>
    initial === "forgot-password"
      ? location.hash.match(/^#otp=(\d{6})$/)?.[1]
      : undefined,
  );
  useEffect(() => {
    if (linkedCode) history.replaceState(history.state, "", location.pathname);
  }, [linkedCode]);
  const [mode, step] = useState(
    linkedCode
      ? "verify-reset-otp"
      : initial === "reset-password" || initial === "verify-reset-otp"
        ? "forgot-password"
        : initial,
  );
  const [remaining, count] = useState(0);
  useEffect(() => {
    if (!remaining) return;
    const timer = setTimeout(() => count(remaining - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);
  const {
    register,
    watch,
    handleSubmit,
    setFocus,
    reset,
    formState: { isSubmitting, touchedFields, isSubmitted },
  } = useForm({ defaultValues: { otp: linkedCode || "" } });
  const [visible, toggle] = useState({}),
    [status, set] = useState("");
  const navigate = useNavigate(),
    values = watch(),
    schema = forms[mode],
    result = schema.safeParse(values);
  const fields = {
    name: "Full name",
    email: "Email",
    otp: "6-digit OTP",
    currentPassword: "Current password",
    password: mode.includes("password") ? "New password" : "Password",
    confirmPassword: "Confirm password",
  };
  async function requestOtp(email) {
    const message = await api.post("/auth/forgot-password", { email });
    reset({ email, otp: "" });
    step("verify-reset-otp");
    count(60);
    set(message);
  }
  const submit = handleSubmit(async (d) => {
    const parsed = schema.safeParse(d);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (issue.path[0] === "token") set(issue.message);
      else setFocus(issue.path[0]);
      return;
    }
    try {
      if (mode === "forgot-password") {
        await requestOtp(parsed.data.email);
        return;
      }
      const data = await api.post("/auth/" + mode, parsed.data);
      if (mode === "verify-reset-otp") {
        reset({ token: data.token, password: "", confirmPassword: "" });
        step("reset-password");
        set("OTP verified. Set your new password within 10 minutes.");
        return;
      }
      if (mode === "login" || mode === "register") {
        const { spaces } = await api.get("/users");
        if (!spaces.length && !pendingInvite())
          await api.post("/workspaces", { name: "My Workspace" });
        await refresh();
        navigate(pendingInvite() ? "/join" : "/dashboard", { replace: true });
        return;
      }
      navigate("/login", { replace: true });
      if (mode.endsWith("-password"))
        window.dispatchEvent(new Event("expired"));
    } catch (e) {
      set(e.message);
    }
  });
  return (
    <main className="max-w-md mx-auto p-4 my-10 space-y-6">
      <Brand />
      <form noValidate onSubmit={submit} className="card space-y-4">
        <h1>{titles[mode]}</h1>
        {Object.entries(fields)
          .filter(([k]) => schema.shape[k])
          .map(([k, label]) => {
            const pass = k.toLowerCase().includes("password"),
              fresh = k === "password" && mode !== "login";
            const error =
              !result.success &&
              (isSubmitted || touchedFields[k]) &&
              result.error.issues.find((i) => i.path[0] === k)?.message;
            return (
              <div key={k}>
                <div className="flex justify-between">
                  <label htmlFor={k}>{label}</label>
                  {pass && mode === "login" && (
                    <Link className="accent" to="/forgot-password">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="flex gap-1 mt-1">
                  <input
                    className="grow"
                    id={k}
                    inputMode={k === "otp" ? "numeric" : undefined}
                    maxLength={k === "otp" ? 6 : undefined}
                    {...register(k)}
                    type={
                      pass && !visible[k]
                        ? "password"
                        : k === "email"
                          ? "email"
                          : "text"
                    }
                    autoComplete={
                      k === "otp"
                        ? "one-time-code"
                        : pass
                          ? mode === "login" || k === "currentPassword"
                            ? "current-password"
                            : "new-password"
                          : k
                    }
                    aria-invalid={!!error}
                    aria-describedby={k + "Error"}
                  />
                  {pass && (
                    <button
                      type="button"
                      aria-label={(visible[k] ? "Hide " : "Show ") + label}
                      onClick={() => toggle({ ...visible, [k]: !visible[k] })}
                    >
                      {visible[k] ? <EyeOff /> : <Eye />}
                    </button>
                  )}
                </div>
                <div id={k + "Error"} role="status" className="text-rose-400">
                  {error}
                </div>
                {fresh &&
                  rules.map(([rule, test]) => (
                    <div
                      key={rule}
                      className={
                        "flex gap-2 items-center text-xs mt-1 " +
                        (test(values.password || "") ? "text-emerald-500" : "")
                      }
                    >
                      {test(values.password || "") ? (
                        <Check size={14} />
                      ) : (
                        <Circle size={12} />
                      )}
                      {rule}
                    </div>
                  ))}
              </div>
            );
          })}
        <p role="status">{status}</p>
        <Button busy={isSubmitting}>{titles[mode]}</Button>
        <div className="flex gap-3 accent">
          {mode === "login" ? (
            <Link to="/register">Create account</Link>
          ) : (
            <Link to="/login">Back to login</Link>
          )}
          {mode === "verify-reset-otp" && (
            <button
              type="button"
              disabled={remaining > 0 || isSubmitting}
              onClick={() =>
                requestOtp(values.email).catch((e) => set(e.message))
              }
            >
              Resend OTP {remaining > 0 && `(${remaining}s)`}
            </button>
          )}
          {(mode === "reset-password" || mode === "verify-reset-otp") && (
            <button
              type="button"
              onClick={() => {
                reset({ email: values.email || "" });
                set("");
                step("forgot-password");
              }}
            >
              {mode === "reset-password" ? "Request new OTP" : "Edit email"}
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
