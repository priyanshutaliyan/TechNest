import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { Eye, EyeOff, Check, Circle } from "lucide-react";
import { forms, rules } from "../../backend/shared/validation/account";
import { api, token } from "./api";
import { Brand, Button } from "./ui";
const titles = {
  register: "Create account",
  login: "Log in",
  "verify-email": "Verify email",
  "reset-password": "Reset password",
  "forgot-password": "Send reset link",
  "change-password": "Change password",
};
export default function Auth({ mode, refresh }) {
  const {
    register,
    watch,
    handleSubmit,
    setFocus,
    formState: { isSubmitting, touchedFields, isSubmitted },
  } = useForm({ defaultValues: { token: token || "" } });
  const [remaining, count] = useState(0);
  useEffect(() => {
    if (remaining) {
      const timer = setTimeout(() => count(remaining - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [remaining]);
  const [visible, toggle] = useState({}),
    [status, set] = useState(""),
    [sent, send] = useState(false);
  const navigate = useNavigate(),
    values = watch(),
    schema = forms[mode],
    result = schema.safeParse(values);
  const fields = {
    name: "Full name",
    email: "Email",
    currentPassword: "Current password",
    password: mode.includes("password") ? "New password" : "Password",
    confirmPassword: "Confirm password",
  };
  const submit = handleSubmit(async (d) => {
    const parsed = schema.safeParse(d);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (issue.path[0] === "token") set(issue.message);
      else setFocus(issue.path[0]);
      return;
    }
    try {
      const data = await api.post("/auth/" + mode, parsed.data);
      if (mode === "register") {
        send(true);
        count(60);
        set(
          data.test
            ? "Test mailbox only. No email sent."
            : data.disabled
              ? "Email disabled. Configure EmailJS to verify."
              : "Check your inbox for a verification link.",
        );
        return;
      }
      if (mode === "forgot-password") {
        set(data);
        return;
      }
      navigate(mode === "login" ? "/dashboard" : "/login");
      if (mode === "login") refresh();
      else if (mode.endsWith("-password"))
        window.dispatchEvent(new Event("expired"));
    } catch (e) {
      set(e.message);
    }
  });
  return (
    <main className="max-w-md mx-auto p-4 my-10 space-y-6">
      <Brand />
      <form noValidate onSubmit={submit} className="card space-y-4">
        <h1>{sent ? "Check your inbox" : titles[mode]}</h1>
        {!sent &&
          Object.entries(fields)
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
                      {...register(k)}
                      type={
                        pass && !visible[k]
                          ? "password"
                          : k === "email"
                            ? "email"
                            : "text"
                      }
                      autoComplete={
                        pass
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
                          (test(values.password || "")
                            ? "text-emerald-500"
                            : "")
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
        {sent ? (
          <>
            <Button
              disabled={remaining > 0}
              type="button"
              onClick={async () => {
                try {
                  await api.post("/auth/resend-verification", {
                    email: values.email,
                  });
                  count(60);
                  set("Requested. Allow 60 seconds between requests.");
                } catch (e) {
                  set(e.message);
                }
              }}
            >
              Resend verification {remaining > 0 && "(" + remaining + "s)"}
            </Button>
            <button
              type="button"
              onClick={() => {
                send(false);
                set("");
              }}
            >
              Edit email
            </button>
          </>
        ) : (
          <Button busy={isSubmitting}>{titles[mode]}</Button>
        )}
        <div className="flex gap-3 accent">
          {mode === "login" ? (
            <Link to="/register">Create account</Link>
          ) : (
            <Link to="/login">Back to login</Link>
          )}
          {mode === "verify-email" && (
            <Link to="/register">Request new link</Link>
          )}
          {mode === "reset-password" && (
            <Link to="/forgot-password">Request new link</Link>
          )}
        </div>
      </form>
    </main>
  );
}
