// Yolculuklar yüklenirken TripCard'ın yerinde görünen gri, yanıp sönen iskelet.
function OneSkeleton() {
  return (
    <div className="trip-card skeleton-card" aria-hidden="true">
      <div className="trip-card-time">
        <span className="skeleton skeleton--line" style={{ width: 44, height: 18 }} />
        <span className="skeleton skeleton--line" style={{ width: 34, height: 12 }} />
      </div>
      <div className="trip-card-body">
        <span className="skeleton skeleton--line" style={{ width: "85%", height: 16 }} />
        <span className="skeleton-row">
          <span className="skeleton skeleton--circle" />
          <span className="skeleton skeleton--line" style={{ width: "40%", height: 12 }} />
        </span>
        <span className="skeleton-row">
          <span className="skeleton skeleton--pill" style={{ width: 90 }} />
          <span className="skeleton skeleton--pill" style={{ width: 60 }} />
        </span>
      </div>
    </div>
  );
}

export default function TripCardSkeleton({ count = 3, label }) {
  return (
    <ul className="trip-list" role="status" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <OneSkeleton />
        </li>
      ))}
    </ul>
  );
}
