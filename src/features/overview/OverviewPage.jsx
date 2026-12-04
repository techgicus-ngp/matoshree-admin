import { useNavigate } from 'react-router-dom';
import { Map } from 'lucide-react';
import { Ridge } from '@/components/brand/Ridge';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
};

export default function OverviewPage() {
  const navigate = useNavigate();
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="page">
      <div>
        <h1 className="greeting">Good {greeting()}</h1>
        <p className="muted">{today}</p>
      </div>

      <section className="hero">
        <div className="hero-body">
          <h2>Your plot layouts</h2>
          <p>Check what is available, update bookings and set category rates.</p>
          <button className="btn btn-accent" onClick={() => navigate('/layouts')}><Map size={17} /> Open layouts</button>
        </div>
        <Ridge className="hero-ridge" />
      </section>
    </div>
  );
}
