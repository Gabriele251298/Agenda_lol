import { useState, useEffect, useCallback, useRef } from 'react';

const API = import.meta.env.VITE_API; // URL della web app Apps Script
const STATI = ['si', 'forse', 'no'];
const COL = { si: '#22c55e', forse: '#f59e0b', no: '#ef4444' };

const iso = d => d.toISOString().slice(0, 10);
const giorni = Array.from({ length: 14 }, (_, i) => {
  const d = new Date();
  d.setDate(d.getDate() + i);
  return d;
});

export default function App() {
  const [auth, setAuth] = useState(() => JSON.parse(localStorage.getItem('auth') || 'null'));
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('disp');
  const [err, setErr] = useState('');

  const call = useCallback(
    async (action = 'get', extra = {}, creds = auth) => {
      try {
        // text/plain evita il preflight CORS, che Apps Script non gestisce
        const r = await fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ ...creds, action, ...extra }),
        });
        const j = await r.json();
        if (j.error) {
          setErr(j.error);
          return false;
        }
        setErr('');
        setData(j);
        return true;
      } catch {
        setErr('Errore di rete');
        return false;
      }
    },
    [auth]
  );

  useEffect(() => {
    if (!auth) return;
    call();
    const t = setInterval(() => call(), 8000); // aggiornamento "quasi live"
    return () => clearInterval(t);
  }, [auth, call]);

  if (!auth) return <Login onLogin={async c => (await call('get', {}, c)) && (localStorage.setItem('auth', JSON.stringify(c)), setAuth(c))} err={err} />;
  if (!data) return <p style={{ padding: 20 }}>Carico…</p>;

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: 12, fontFamily: 'system-ui' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <b>👋 {auth.nome}</b>
        <button onClick={() => (localStorage.removeItem('auth'), setAuth(null), setData(null))}>Esci</button>
      </header>
      <nav style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
        {[['disp', '📅 Disponibilità'], ['rank', '🏆 Classifica'], ['chat', '💬 Chat']].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} style={{ flex: 1, padding: 8, fontWeight: tab === k ? 700 : 400 }}>
            {l}
          </button>
        ))}
      </nav>
      {err && <p style={{ color: 'red' }}>{err}</p>}
      {tab === 'disp' && <Disp data={data} me={auth.nome} call={call} />}
      {tab === 'rank' && <Rank data={data} me={auth.nome} call={call} />}
      {tab === 'chat' && <Chat data={data} me={auth.nome} call={call} />}
    </div>
  );
}

function Login({ onLogin, err }) {
  const [f, setF] = useState({ nome: '', pin: '', codice: '' });
  const set = k => e => setF({ ...f, [k]: e.target.value });
  return (
    <div style={{ maxWidth: 320, margin: '60px auto', display: 'grid', gap: 8, fontFamily: 'system-ui' }}>
      <h2>Agenda del gruppo</h2>
      <input placeholder="Nome" value={f.nome} onChange={set('nome')} />
      <input placeholder="PIN" type="password" value={f.pin} onChange={set('pin')} />
      <input placeholder="Codice gruppo (solo la prima volta)" value={f.codice} onChange={set('codice')} />
      <button onClick={() => onLogin(f)}>Entra</button>
      {err && <p style={{ color: 'red' }}>{err}</p>}
    </div>
  );
}

function Disp({ data, me, call }) {
  const stato = (u, d) => data.disp.find(x => x.utente === u && x.data === d)?.stato;
  const cycle = d => {
    const cur = stato(me, d);
    call('disp', { data: d, stato: STATI[(STATI.indexOf(cur) + 1) % 3] });
  };
  const conta = d => data.disp.filter(x => x.data === d && x.stato === 'si').length;
  const best = Math.max(...giorni.map(g => conta(iso(g))));

  return (
    <div>
      <small>Tocca un giorno per cambiare: sì → forse → no</small>
      {giorni.map(g => {
        const d = iso(g);
        const s = stato(me, d);
        const chi = data.disp.filter(x => x.data === d && x.stato === 'si').map(x => x.utente);
        return (
          <div key={d} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 8, marginTop: 6, borderRadius: 8, border: '1px solid #ddd', background: best > 0 && chi.length === best ? '#f0fdf4' : 'transparent' }}>
            <button onClick={() => cycle(d)} style={{ width: 70, background: COL[s] || '#e5e7eb', color: s ? '#fff' : '#000', border: 0, borderRadius: 6, padding: 6 }}>
              {s || '—'}
            </button>
            <div style={{ flex: 1 }}>
              <b>{g.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })}</b>
              <div style={{ fontSize: 12, color: '#666' }}>{chi.join(', ') || 'nessuno ancora'}</div>
            </div>
            <b>{chi.length}/{data.utenti.length}</b>
          </div>
        );
      })}
    </div>
  );
}

function Rank({ data, me, call }) {
  const [t, setT] = useState('');
  const media = id => {
    const v = data.voti.filter(x => x.propostaId === id).map(x => +x.voto);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  };
  const mio = id => +data.voti.find(x => x.propostaId === id && x.utente === me)?.voto || 0;
  const lista = [...data.proposte].sort((a, b) => media(b.id) - media(a.id));

  return (
    <div>
      <div style={{ display: 'flex', gap: 6 }}>
        <input style={{ flex: 1 }} placeholder="Nuova proposta (es. Pizza da Gigi)" value={t} onChange={e => setT(e.target.value)} />
        <button onClick={() => t.trim() && (call('proposta', { titolo: t.trim() }), setT(''))}>Aggiungi</button>
      </div>
      {lista.map((p, i) => (
        <div key={p.id} style={{ padding: 8, marginTop: 6, border: '1px solid #ddd', borderRadius: 8 }}>
          <b>#{i + 1} {p.titolo}</b> <small>({media(p.id).toFixed(1)} ★ · di {p.autore})</small>
          <div>
            {[1, 2, 3, 4, 5].map(n => (
              <button key={n} onClick={() => call('voto', { id: p.id, voto: n })} style={{ border: 0, background: 'none', fontSize: 22, cursor: 'pointer', opacity: n <= mio(p.id) ? 1 : 0.25 }}>
                ★
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Chat({ data, me, call }) {
  const [t, setT] = useState('');
  const end = useRef();
  useEffect(() => end.current?.scrollIntoView(), [data.msgs.length]);
  const send = () => t.trim() && (call('msg', { testo: t.trim() }), setT(''));

  return (
    <div>
      <div style={{ height: '55vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {data.msgs.map((m, i) => (
          <div key={i} style={{ alignSelf: m.utente === me ? 'flex-end' : 'flex-start', background: m.utente === me ? '#dbeafe' : '#f3f4f6', padding: '6px 10px', borderRadius: 10, maxWidth: '80%' }}>
            <small><b>{m.utente}</b> · {new Date(m.ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</small>
            <div>{m.testo}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <input style={{ flex: 1 }} value={t} onChange={e => setT(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Scrivi…" />
        <button onClick={send}>Invia</button>
      </div>
    </div>
  );
}