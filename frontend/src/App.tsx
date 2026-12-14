import { useEffect, useState } from "react";
import { sessionMinutes } from "./api";
import Chat from "./Chat";
import Documents from "./Documents";
import Login from "./Login";

export default function App() {
  const [tenant, setTenant] = useState(sessionStorage.getItem("tenant"));
  const [menu, setMenu] = useState(false);
  const [docCount, setDocCount] = useState(0);
  const [minutes, setMinutes] = useState(sessionMinutes);

  function logout() {
    sessionStorage.clear();
    setTenant(null);
  }

  useEffect(() => {
    if (!tenant) return;
    const tick = () => {
      const left = sessionMinutes();
      setMinutes(left);
      if (left === 0) logout();
    };
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, [tenant]);

  if (!tenant) return <Login onLogin={setTenant} />;
  return (
    <div className="layout">
      <aside className={menu ? "open" : ""}>
        <div className="brand"><span className="logo">A</span>AnswerDesk</div>
        <div className="workspace">
          <small>Workspace</small>
          <strong>{tenant}</strong>
        </div>
        <Documents onCount={setDocCount} />
        <footer>
          <small>Session ends in {Math.floor(minutes / 60)}h {minutes % 60}m</small>
          <button className="ghost" onClick={logout}>Log out</button>
        </footer>
      </aside>
      {menu && <div className="shade" onClick={() => setMenu(false)} />}
      <Chat tenant={tenant} docCount={docCount} onMenu={() => setMenu(true)} />
    </div>
  );
}
