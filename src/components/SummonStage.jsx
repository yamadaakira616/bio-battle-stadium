import { getSummonTheme } from '../data/summonThemes.js';
import { getCardRarity } from '../data/cardRarity.js';
import Icon from './Icon.jsx';
import RarityBadge from './RarityBadge.jsx';
import '../summon-stage.css';

const SCENERY = {
  sealed: 'jungle', normal: 'jungle', gyro: 'jungle', tide: 'ocean', amber: 'volcano',
  thunder: 'jungle', legend: 'volcano',
};
const BEAMS = Array.from({ length: 16 }, (_, i) => ({
  '--angle': `${360 * i / 16}deg`,
  '--reach': `${74 + (i * 11) % 27}%`,
}));
const MOTES = Array.from({ length: 16 }, (_, i) => ({
  left: `${(i * 29 + 8) % 97}%`,
  top: `${(i * 23 + 17) % 93}%`,
  '--delay': `${(i % 7) * -0.23}s`,
  '--drift': `${(i % 2 ? 1 : -1) * (10 + i % 6 * 4)}px`,
}));

const RANK_FIELDS = {
  common: { effect: 'ripple', count: 1 },
  uncommon: { effect: 'crosswind', count: 2 },
  rare: { effect: 'pillars', count: 3 },
  super: { effect: 'crystals', count: 8 },
  ultra: { effect: 'wings', count: 2 },
  legend: { effect: 'prism', count: 3 },
};

function RankField({ rarity }) {
  const { effect, count } = RANK_FIELDS[rarity.id];
  return (
    <div className="summon-rank-field" data-effect={effect} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <i key={index} style={{ '--index': index }} />
      ))}
    </div>
  );
}

function Seal() {
  return (
    <div className="summon-seal" aria-hidden="true">
      <div className="summon-seal-rim" />
      <div className="summon-seal-lattice"><i /><i /><i /></div>
      <div className="summon-seal-track">
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} style={{ '--angle': `${i * 45}deg` }} />
        ))}
      </div>
    </div>
  );
}

export default function SummonStage({ card, phase, isNew, seriesLabel }) {
  const exposed = card && (phase === 'reveal' || phase === 'result');
  const theme = exposed ? getSummonTheme(card) : 'sealed';
  const rarity = exposed ? getCardRarity(card) : null;
  const scenery = `${import.meta.env.BASE_URL}assets/adventure/${SCENERY[theme]}.webp`;

  return (
    <div className="summon-stage" data-theme={theme} data-rarity={rarity?.id} data-phase={phase}
      data-new={exposed && isNew || undefined} style={rarity ? { '--rank-color': rarity.color } : undefined}>
      <div className="summon-land" style={{ backgroundImage: `url("${scenery}")` }} aria-hidden="true" />
      <div className="summon-light" aria-hidden="true" />
      <div className="summon-plinth" aria-hidden="true" />
      <Seal />
      {rarity && <RankField rarity={rarity} />}
      <div className="summon-motes" aria-hidden="true">
        {MOTES.map((style, i) => <i key={i} style={style} />)}
      </div>
      <div className="summon-beams" aria-hidden="true">
        {BEAMS.map((style, i) => <i key={i} style={style} />)}
      </div>
      <div className="summon-core" aria-hidden="true">
        <div className="summon-core-glow" />
        <div className="summon-stone"><i /><i /><i /></div>
        <i className="summon-core-band" />
        <i className="summon-core-band summon-core-band-cross" />
      </div>
      {exposed ? (
        <div className="summon-card-anchor">
          <figure className="summon-card" data-illustrated={card.featured ? 'true' : 'false'}>
            <div className="summon-card-picture">
              <img src={card.imagePath} alt={card.name} width="400" height="400" />
            </div>
            <figcaption>
              <span className="summon-card-seal" aria-hidden="true">✦</span>
              <span>{seriesLabel}</span>
            </figcaption>
          </figure>
        </div>
      ) : phase === 'portal' && (
        <div className="summon-card-anchor" aria-hidden="true">
          <div className="summon-card-back"><Icon name="compass" size={58} /></div>
        </div>
      )}
      {exposed && phase === 'reveal' && (
        <div className="summon-cut" aria-hidden="true">
          <div className="summon-cut-strip">
            <img src={card.imagePath} alt="" />
            {card.legendary && <b>伝説降臨</b>}
          </div>
        </div>
      )}
      <div className="summon-optics" aria-hidden="true"><i /><i /><i /><i /></div>
      {rarity && <div className="summon-rank-badge" id="summon-rank"><RarityBadge rarity={rarity} /></div>}
    </div>
  );
}
