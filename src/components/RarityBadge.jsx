import '../rarity.css';

export default function RarityBadge({ rarity }) {
  return (
    <span className="rarity-badge" data-rarity={rarity.id} style={{ '--rarity-color': rarity.color }}>
      <span className="rarity-stars" aria-hidden="true">{'★'.repeat(rarity.stars)}</span>
      <span className="sr-only">星{rarity.stars}つ、</span>
      <span className="rarity-label">{rarity.label}</span>
    </span>
  );
}
