import { FormEvent, useState } from "react";
import { api } from "./api";

export default function Login({ onLogin }: { onLogin: (tenant: string) => void }) {
  const [isNew, setNew] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [workspace, setWorkspace] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      const res = await api<{ token: string; tenant: string }>(isNew ? "/auth/register" : "/auth/login", {
        method: "POST", body: JSON.stringify(body),
      });
      sessionStorage.setItem("token", res.token);
      sessionStorage.setItem("tenant", res.tenant);
      onLogin(res.tenant);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const tab = (value: boolean, label: string) => (
    <button type="button" className={isNew === value ? "active" : ""} onClick={() => { setNew(value); setError(""); }}>
      {label}
    </button>
  );

  return (
    <div className="auth">
      <section className="hero">
        <div className="brand"><span className="logo">A</span>AnswerDesk</div>
        <h1>Answers from your documents, with proof.</h1>
        <ul>
          <li>Ask in English, हिंदी or मराठी</li>
          <li>Grounded answers, no guesswork</li>
          <li>A private workspace for each team</li>
        </ul>
      </section>
      <section className="panel">
        <form onSubmit={submit}>
          <h2>{isNew ? "Create your workspace" : "Welcome back"}</h2>
          <div className="tabs">{tab(false, "Log in")}{tab(true, "Sign up")}</div>
          <label>Username or email
            <input name="username" autoComplete="username" minLength={3} maxLength={50} required autoFocus />
          </label>
          <label>Password
            <span className="password">
              <input name="password" type={show ? "text" : "password"} minLength={8} required
                     autoComplete={isNew ? "new-password" : "current-password"} />
              <button type="button" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
            </span>
          </label>
          {isNew && (
            <label>Workspace name
              <input name="tenant" value={workspace} required pattern="[a-z0-9\-]{3,40}"
                     onChange={(e) => setWorkspace(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} />
              <small>3 to 40 characters: small letters, numbers and hyphen</small>
            </label>
          )}
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Please wait..." : isNew ? "Create account" : "Log in"}
          </button>
        </form>
      </section>
    </div>
  );
}
