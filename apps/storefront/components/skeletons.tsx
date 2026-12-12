/**
 * Shimmering placeholders shown the instant a page is asked for (Next's loading.tsx), in the
 * shape of what is coming, so the tap answers at once while the server prepares the page.
 */
export function GridSkeleton({ cards = 6, title = true }: { cards?: number; title?: boolean }) {
  return (
    <main id="content" className="container skeleton-page" aria-busy="true">
      <span className="sr-only" role="status">
        جارٍ التحميل…
      </span>
      {title && (
        <div className="page-hero skeleton-hero" aria-hidden="true">
          <i className="sk sk-line sk-short" />
          <i className="sk sk-title" />
          <i className="sk sk-line" />
        </div>
      )}
      <div className="skeleton-chips" aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <i key={index} className="sk sk-chip" />
        ))}
      </div>
      <div className="product-grid" aria-hidden="true">
        {Array.from({ length: cards }, (_, index) => (
          <div key={index} className="skeleton-card">
            <i className="sk sk-media" />
            <i className="sk sk-line" />
            <i className="sk sk-line sk-short" />
          </div>
        ))}
      </div>
    </main>
  );
}

export function ProductSkeleton() {
  return (
    <main id="content" className="container skeleton-page" aria-busy="true">
      <span className="sr-only" role="status">
        جارٍ التحميل…
      </span>
      <div className="pdp skeleton-pdp" aria-hidden="true">
        <div className="skeleton-gallery">
          <i className="sk sk-media" />
          <i className="sk sk-media" />
        </div>
        <div className="skeleton-details">
          <i className="sk sk-line sk-short" />
          <i className="sk sk-title" />
          <i className="sk sk-line sk-short" />
          <i className="sk sk-line" />
          <i className="sk sk-line" />
          <div className="skeleton-chips">
            {Array.from({ length: 5 }, (_, index) => (
              <i key={index} className="sk sk-dot" />
            ))}
          </div>
          <i className="sk sk-button" />
        </div>
      </div>
    </main>
  );
}
