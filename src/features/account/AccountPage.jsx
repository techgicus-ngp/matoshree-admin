import { useAuth } from '@/context/AuthContext';

/** Home page for signed-in users who are not admins. */
export default function AccountPage() {
  const { user } = useAuth();
  const rows = [['Name', user.name], ['Email', user.email], ['Group', user.groupName]].filter(([, v]) => v);

  return (
    <div className="page">
      <div>
        <h1 className="greeting">Welcome, {user.name}</h1>
        <p className="muted">Your account is active. Contact your administrator for plot details.</p>
      </div>
      <dl className="card details">
        {rows.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
    </div>
  );
}
