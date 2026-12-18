import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageRef } from '../components/ui';
import { assoLeft, assoPages, assoRight, type Choice, type Item, type ItemView } from './content';
import { PLAYER_BY_ID, shortOf } from './players';
import { isOnline, serverNow, type PlayerState } from './presence';

const LETTERS = ['A', 'B', 'C', 'D'];

/* ——— Emblèmes : dessins originaux inspirés des couleurs des clubs (aucun logo officiel) ——— */
export function Emblem({ id, size = 48 }: { id: string; size?: number }) {
  const def = PLAYER_BY_ID[id];
  const label = def?.short ?? id.toUpperCase();
  const uid = `em-${id}`;
  if (id === 'oa')
    return (
      <svg className="emblem" width={size} height={size} viewBox="0 0 64 72" role="img" aria-label={`Emblème ${label}`}>
        <defs>
          <clipPath id={uid}>
            <path d="M32 2 L60 10 V34 C60 52 46 64 32 70 C18 64 4 52 4 34 V10 Z" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${uid})`}>
          <rect width="64" height="72" fill="#ffffff" />
          {[8, 24, 40, 56].map((x) => (
            <rect key={x} x={x - 4} width="8" height="72" fill="#5bbcf0" />
          ))}
          <rect y="22" width="64" height="22" fill="#0b4f80" opacity="0.92" />
        </g>
        <path d="M32 2 L60 10 V34 C60 52 46 64 32 70 C18 64 4 52 4 34 V10 Z" fill="none" stroke="#0b4f80" strokeWidth="3" />
        <text x="32" y="39" textAnchor="middle" fontSize="15" fontWeight="800" fill="#ffffff" fontFamily="system-ui, sans-serif">
          OA
        </text>
        <path d="M32 50 l2.4 4.8 5.3.8-3.8 3.7.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.8-3.7 5.3-.8z" fill="#0b4f80" />
      </svg>
    );
  if (id === 'jsk')
    return (
      <svg className="emblem" width={size} height={size} viewBox="0 0 64 72" role="img" aria-label={`Emblème ${label}`}>
        <defs>
          <clipPath id={uid}>
            <path d="M32 2 L60 10 V34 C60 52 46 64 32 70 C18 64 4 52 4 34 V10 Z" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${uid})`}>
          <rect width="64" height="72" fill="#f5cc00" />
          <path d="M64 0 V72 H0 Z" fill="#0b7a3b" />
          <rect y="24" width="64" height="20" fill="#ffffff" opacity="0.9" />
        </g>
        <path d="M32 2 L60 10 V34 C60 52 46 64 32 70 C18 64 4 52 4 34 V10 Z" fill="none" stroke="#0b5a2c" strokeWidth="3" />
        <text x="32" y="39.5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0b5a2c" fontFamily="system-ui, sans-serif">
          JSK
        </text>
      </svg>
    );
  const [a, b] = def?.colors ?? ['#1f4fa8', '#4a77d1'];
  return (
    <svg className="emblem" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`Emblème ${label}`}>
      <circle cx="32" cy="32" r="29" fill={b} stroke={a} strokeWidth="4" />
      <text x="32" y="38" textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">
        {label}
      </text>
    </svg>
  );
}

export function PresenceBadge({ player, id }: { player: PlayerState | undefined; id: string }) {
  const online = isOnline(player);
  const seen = player?.lastSeen ? agoText(serverNow() - player.lastSeen) : null;
  return (
    <span className={`presence ${online ? 'on' : 'off'}`}>
      <span className="dot" aria-hidden />
      {shortOf(id)} {online ? 'en ligne' : 'hors ligne'}
      {online && player?.activity ? <span className="muted"> · {player.activity}</span> : null}
      {!online && seen ? <span className="muted"> · vu {seen}</span> : null}
    </span>
  );
}

export function agoText(msAgo: number): string {
  const m = Math.round(msAgo / 60000);
  if (m < 1) return 'à l’instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} j`;
}

export function formatDuration(ms: number | null): string {
  if (ms === null || ms < 0) return '—';
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}

/** Re-rendu régulier pour les comptes à rebours (heure du serveur). */
export function useNow(interval = 250): number {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), interval);
    return () => clearInterval(t);
  }, [interval]);
  return now;
}

export function Countdown({ deadline, totalMs, label = 'Temps restant' }: { deadline: number; totalMs: number; label?: string }) {
  const now = useNow();
  // Pendant le court délai d’affichage d’une nouvelle question, le chrono reste plein.
  const left = Math.min(totalMs, Math.max(0, deadline - now));
  const ratio = totalMs > 0 ? left / totalMs : 0;
  const urgent = left < Math.min(5000, totalMs * 0.25);
  return (
    <div className={`countdown ${urgent ? 'urgent' : ''}`} role="timer" aria-label={`${label} : ${Math.ceil(left / 1000)} secondes`}>
      <div className="countdown-bar">
        <div style={{ width: `${ratio * 100}%` }} />
      </div>
      <span className="countdown-text">{left >= 60000 ? formatDuration(left) : `${Math.ceil(left / 1000)} s`}</span>
    </div>
  );
}

/* ——— Affichage d’une question (QCM, vrai/faux, devine le terme, association) ——— */

export interface Marks {
  /** Joueurs ayant choisi chaque valeur (affiché après correction). */
  [value: number]: string[];
}

export function ItemPlayer({
  item,
  view,
  chosen,
  reveal,
  disabled,
  onChoose,
  marks,
  proposal,
}: {
  item: Item;
  view: ItemView;
  chosen: Choice | null | undefined;
  reveal: boolean;
  disabled?: boolean;
  onChoose: (c: Choice) => void;
  marks?: Marks;
  proposal?: { choice: Choice; by: string } | null;
}) {
  if (item.t === 'asso') return <AssoPlayer item={item} chosen={chosen as number[] | null} reveal={reveal} disabled={disabled} onChoose={onChoose} />;
  const correctValue = item.ans as number;
  return (
    <div className="qcm item-player">
      <div className="row">
        <span className="chip">{view.kindLabel}</span>
      </div>
      <div className="qcm-question">{view.prompt}</div>
      {view.sub && <div className="item-sub">{view.sub}</div>}
      <div className={`choices ${item.t === 'vf' ? 'vf' : ''}`} role="group" aria-label="Propositions">
        {view.options.map((o, pos) => {
          let cls = 'choice';
          const isChosen = chosen === o.value;
          if (reveal) {
            if (o.value === correctValue) cls += ' correct';
            else if (isChosen) cls += ' wrong';
          } else if (isChosen) cls += ' selected';
          if (proposal && proposal.choice === o.value && !reveal) cls += ' proposed';
          const who = marks?.[o.value] ?? [];
          return (
            <button key={o.value} className={cls} disabled={disabled || reveal || chosen !== null && chosen !== undefined} onClick={() => onChoose(o.value)}>
              <span className="letter" aria-hidden>
                {reveal && o.value === correctValue ? '✓' : reveal && isChosen ? '✗' : item.t === 'vf' ? (o.value === 0 ? 'V' : 'F') : LETTERS[pos]}
              </span>
              <span className="grow">{o.label}</span>
              {proposal && proposal.choice === o.value && !reveal && <span className="chip">Proposé par {shortOf(proposal.by)}</span>}
              {reveal && who.length > 0 && (
                <span className="who">
                  {who.map((p) => (
                    <span key={p} className={`who-tag t-${p}`}>
                      {shortOf(p)}
                    </span>
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Correction et explication, avec lien vers la fiche pour réviser la notion. */
export function Explanation({ view, correct }: { view: ItemView; correct?: boolean | null }) {
  return (
    <div className={`callout ${correct === true ? 'good' : correct === false ? 'bad' : ''} feedback`} role="status">
      {correct !== undefined && correct !== null && <strong>{correct ? 'Bonne réponse ! ' : 'Raté. '}</strong>}
      <span>
        Réponse : <strong>{view.answer}</strong>
      </span>
      {view.explanation && <div style={{ marginTop: 4 }}>{view.explanation}</div>}
      <div className="row" style={{ marginTop: '0.5rem' }}>
        {view.pages && view.pages.length > 0 && <PageRef pages={view.pages} />}
        {view.chapter && (
          <Link className="chip" to={`/fiche/${view.chapter}`}>
            Revoir la fiche
          </Link>
        )}
      </div>
      {view.question?.horsLivret && <div className="small muted" style={{ marginTop: 4 }}>{view.question.horsLivret}</div>}
    </div>
  );
}

/** Associer : toucher un élément à gauche puis son partenaire à droite. */
function AssoPlayer({
  item,
  chosen,
  reveal,
  disabled,
  onChoose,
}: {
  item: Extract<Item, { t: 'asso' }>;
  chosen: number[] | null;
  reveal: boolean;
  disabled?: boolean;
  onChoose: (c: Choice) => void;
}) {
  const [links, setLinks] = useState<(number | null)[]>([null, null, null, null]);
  const [active, setActive] = useState<number | null>(0);
  const final = chosen ?? null;
  const shown = final ?? links;
  const locked = disabled || reveal || final !== null;
  const right = useMemo(() => item.o.map((pairIdx) => assoRight(item.set, item.pairs[pairIdx])), [item]);
  useEffect(() => {
    setLinks([null, null, null, null]);
    setActive(0);
  }, [item]);

  function pickRight(pos: number) {
    if (locked || active === null) return;
    const next = links.map((l) => (l === pos ? null : l));
    next[active] = pos;
    setLinks(next);
    const free = next.findIndex((l) => l === null);
    setActive(free === -1 ? null : free);
  }
  const complete = links.every((l) => l !== null);
  return (
    <div className="qcm item-player">
      <div className="row">
        <span className="chip">{item.set === 'dates' ? 'Associer : dates et événements' : 'Associer : termes et définitions'}</span>
      </div>
      <div className="qcm-question">{item.set === 'dates' ? 'Reliez chaque date à son événement.' : 'Reliez chaque terme à sa définition.'}</div>
      <p className="small muted" style={{ margin: 0 }}>
        Touchez une ligne de gauche, puis la proposition qui lui correspond à droite.
      </p>
      <div className="asso">
        <div className="asso-col">
          {item.pairs.map((id, i) => {
            const pos = shown[i];
            const ok = reveal && pos === item.ans[i];
            const ko = reveal && pos !== item.ans[i];
            return (
              <button
                key={id}
                className={`asso-cell left ${active === i && !locked ? 'active' : ''} ${ok ? 'correct' : ''} ${ko ? 'wrong' : ''}`}
                disabled={locked}
                onClick={() => setActive(i)}
              >
                <span className="asso-num">{i + 1}</span>
                <span className="grow">{assoLeft(item.set, id)}</span>
                {pos !== null && pos !== undefined && <span className="asso-link">→ {String.fromCharCode(65 + pos)}</span>}
              </button>
            );
          })}
        </div>
        <div className="asso-col">
          {right.map((label, pos) => {
            const usedBy = shown.findIndex((l) => l === pos);
            return (
              <button key={pos} className={`asso-cell right ${usedBy >= 0 ? 'used' : ''}`} disabled={locked} onClick={() => pickRight(pos)}>
                <span className="asso-num">{String.fromCharCode(65 + pos)}</span>
                <span className="grow">{label}</span>
                {usedBy >= 0 && <span className="asso-link">{usedBy + 1}</span>}
              </button>
            );
          })}
        </div>
      </div>
      {!locked && (
        <div className="row">
          <button className="btn primary" disabled={!complete} onClick={() => onChoose(links as number[])}>
            Valider mes associations
          </button>
          <button className="btn ghost small" onClick={() => (setLinks([null, null, null, null]), setActive(0))}>
            Effacer
          </button>
        </div>
      )}
      {reveal && (
        <div className="callout feedback">
          <strong>Correction :</strong>
          <ul className="asso-key">
            {item.pairs.map((id) => (
              <li key={id}>
                <strong>{assoLeft(item.set, id)}</strong> → {assoRight(item.set, id)} <PageRef pages={assoPages(item.set, id)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ScorePill({ id, points, sub, active }: { id: string; points: number | string; sub?: string; active?: boolean }) {
  return (
    <div className={`score-pill t-${id} ${active ? 'active' : ''}`}>
      <Emblem id={id} size={34} />
      <div>
        <div className="score-name">{shortOf(id)}</div>
        {sub && <div className="tiny muted">{sub}</div>}
      </div>
      <div className="score-points">{points}</div>
    </div>
  );
}
