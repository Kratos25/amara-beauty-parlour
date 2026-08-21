"use client";

import { useEffect, useRef, useState } from "react";
import { supabase, TABLES } from "@/lib/supabase";

const categories = ["All", "Hair", "Skin", "Nails", "Bridal", "Makeup", "Wellness"];

interface GalleryItem {
  id: string;
  url: string;
  category: string;
  caption: string;
}

function useInView(threshold = 0.1) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setVisible(true); },
      { threshold }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, [threshold]);
  return { ref, visible };
}

const ITEMS_PER_PAGE = 12;

export default function Gallery() {
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [lightbox, setLightbox] = useState<GalleryItem | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const { ref: headRef, visible: headVisible } = useInView(0.2);
  const { ref: gridRef, visible: gridVisible } = useInView(0.05);

  useEffect(() => {
    const fetchGallery = async () => {
      const { data } = await supabase
        .from(TABLES.gallery)
        .select("*")
        .order("created_at", { ascending: false });
      if (data) setGalleryItems(data);
    };
    fetchGallery();
  }, []);

  useEffect(() => {
    setShowAll(false);
  }, [activeCategory]);

  // Keyboard nav for lightbox
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft")  goPrev();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [lightboxIndex]);

  const filtered = activeCategory === "All"
    ? galleryItems
    : galleryItems.filter(i => i.category === activeCategory);

  const displayed = showAll ? filtered : filtered.slice(0, ITEMS_PER_PAGE);

  const openLightbox = (item: GalleryItem, index: number) => {
    setLightbox(item);
    setLightboxIndex(index);
  };

  const goNext = () => {
    const next = (lightboxIndex + 1) % displayed.length;
    setLightbox(displayed[next]);
    setLightboxIndex(next);
  };

  const goPrev = () => {
    const prev = (lightboxIndex - 1 + displayed.length) % displayed.length;
    setLightbox(displayed[prev]);
    setLightboxIndex(prev);
  };

  return (
    <section id="gallery" style={{ backgroundColor: "#F9F5F0", padding: "5rem 1rem", overflow: "hidden" }}>

      {/* Header */}
      <div
        ref={headRef}
        style={{
          textAlign: "center",
          marginBottom: "2.5rem",
          opacity: headVisible ? 1 : 0,
          transform: headVisible ? "translateY(0)" : "translateY(20px)",
          transition: "opacity 0.7s ease, transform 0.7s ease",
        }}
      >
        <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "11px", letterSpacing: "0.35em", textTransform: "uppercase", color: "#C9A96E", marginBottom: "0.75rem" }}>
          Our Work
        </p>
        <div style={{ width: "50px", height: "1px", margin: "0 auto 1.25rem", background: "linear-gradient(90deg, transparent, #C9A96E, transparent)" }} />
        <h2 style={{ fontFamily: "var(--font-cormorant)", fontSize: "clamp(2rem, 5vw, 3.5rem)", fontWeight: 300, color: "#1C1C1E", lineHeight: 1.1, marginBottom: "2rem" }}>
          Beauty We've <span style={{ color: "#B5485A", fontStyle: "italic" }}>Created</span>
        </h2>

        {/* Category tabs — scrollable on mobile */}
        <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", paddingBottom: "4px" }}>
          <div style={{ display: "flex", justifyContent: "center", gap: "0.4rem", minWidth: "max-content", margin: "0 auto", padding: "0 1rem" }}>
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                style={{
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "10px",
                  letterSpacing: "0.15em",
                  textTransform: "uppercase",
                  padding: "8px 16px",
                  border: "1px solid",
                  borderColor: activeCategory === cat ? "#B5485A" : "#D4C8C2",
                  backgroundColor: activeCategory === cat ? "#B5485A" : "transparent",
                  color: activeCategory === cat ? "#FDFAF5" : "#6B6460",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                  whiteSpace: "nowrap",
                  borderRadius: "2px",
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Count */}
      <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
        <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "10px", letterSpacing: "0.15em", textTransform: "uppercase", color: "#6B6460" }}>
          {filtered.length} {activeCategory === "All" ? "photos" : activeCategory + " photos"}
        </p>
      </div>

      {/* Grid */}
      <div
        ref={gridRef}
        style={{
          maxWidth: "1280px",
          margin: "0 auto",
          opacity: gridVisible ? 1 : 0,
          transition: "opacity 0.6s ease",
        }}
      >
        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "4rem 0" }}>
            <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.9rem", color: "#6B6460" }}>
              No photos in this category yet.
            </p>
          </div>
        ) : (
          <>
            {/* Responsive grid — 2 cols mobile, 3 tablet, 4 desktop */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: "6px",
            }}
              className="gallery-grid"
            >
              {displayed.map((item, i) => (
                <div
                  key={item.id}
                  onClick={() => openLightbox(item, i)}
                  className="gallery-item"
                  style={{
                    position: "relative",
                    overflow: "hidden",
                    cursor: "pointer",
                    aspectRatio: "1/1",
                    backgroundColor: "#E8DDD5",
                    opacity: gridVisible ? 1 : 0,
                    transform: gridVisible ? "scale(1)" : "scale(0.97)",
                    transition: `opacity 0.4s ease ${Math.min(i * 0.03, 0.3)}s, transform 0.4s ease ${Math.min(i * 0.03, 0.3)}s`,
                  }}
                >
                  <img
                    src={item.url}
                    alt={item.caption || item.category}
                    loading="lazy"
                    className="gallery-img"
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", transition: "transform 0.4s ease" }}
                  />

                  {/* Hover overlay */}
                  <div className="gallery-overlay" style={{ position: "absolute", inset: 0, backgroundColor: "rgba(181,72,90,0.7)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "4px", opacity: 0, transition: "opacity 0.25s ease" }}>
                    <span style={{ color: "#FDFAF5", fontSize: "1.5rem", lineHeight: 1 }}>+</span>
                    <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "8px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(253,250,245,0.85)" }}>
                      {item.category}
                    </p>
                  </div>

                  {/* Category tag */}
                  <div style={{ position: "absolute", top: "6px", left: "6px", backgroundColor: "rgba(28,28,30,0.65)", backdropFilter: "blur(4px)", padding: "3px 8px" }}>
                    <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "7px", letterSpacing: "0.15em", textTransform: "uppercase", color: "#C9A96E" }}>
                      {item.category}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Show more / less */}
            {filtered.length > ITEMS_PER_PAGE && (
              <div style={{ textAlign: "center", marginTop: "2rem" }}>
                <button
                  onClick={() => setShowAll(!showAll)}
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "11px",
                    letterSpacing: "0.2em",
                    textTransform: "uppercase",
                    backgroundColor: "transparent",
                    color: "#B5485A",
                    border: "1px solid #B5485A",
                    padding: "12px 36px",
                    cursor: "pointer",
                    transition: "all 0.25s ease",
                  }}
                  className="show-more-btn"
                >
                  {showAll ? "Show Less" : `Show All ${filtered.length} Photos`}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Lightbox with prev/next */}
      {lightbox && (
        <div
          style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.95)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={() => setLightbox(null)}
        >
          {/* Close */}
          <button
            onClick={() => setLightbox(null)}
            style={{ position: "absolute", top: "1rem", right: "1rem", width: "40px", height: "40px", borderRadius: "50%", border: "1px solid rgba(255,255,255,0.2)", backgroundColor: "transparent", color: "#FDFAF5", fontSize: "1.1rem", cursor: "pointer", zIndex: 101 }}>
            ✕
          </button>

          {/* Prev */}
          <button
            onClick={e => { e.stopPropagation(); goPrev(); }}
            style={{ position: "absolute", left: "1rem", top: "50%", transform: "translateY(-50%)", width: "44px", height: "44px", borderRadius: "50%", border: "1px solid rgba(255,255,255,0.2)", backgroundColor: "rgba(0,0,0,0.5)", color: "#FDFAF5", fontSize: "1.2rem", cursor: "pointer", zIndex: 101, display: "flex", alignItems: "center", justifyContent: "center" }}>
            ←
          </button>

          {/* Image */}
          <div style={{ maxWidth: "min(90vw, 800px)", maxHeight: "85vh", position: "relative" }} onClick={e => e.stopPropagation()}>
            <img
              src={lightbox.url}
              alt={lightbox.caption || lightbox.category}
              style={{ maxWidth: "100%", maxHeight: "85vh", objectFit: "contain", display: "block" }}
            />
            {/* Caption */}
            {lightbox.caption && (
              <p style={{ textAlign: "center", marginTop: "0.75rem", fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.6)" }}>
                {lightbox.caption}
              </p>
            )}
            {/* Counter */}
            <p style={{ textAlign: "center", marginTop: "0.5rem", fontFamily: "var(--font-dm-sans)", fontSize: "10px", letterSpacing: "0.15em", color: "rgba(255,255,255,0.35)" }}>
              {lightboxIndex + 1} / {displayed.length}
            </p>
          </div>

          {/* Next */}
          <button
            onClick={e => { e.stopPropagation(); goNext(); }}
            style={{ position: "absolute", right: "1rem", top: "50%", transform: "translateY(-50%)", width: "44px", height: "44px", borderRadius: "50%", border: "1px solid rgba(255,255,255,0.2)", backgroundColor: "rgba(0,0,0,0.5)", color: "#FDFAF5", fontSize: "1.2rem", cursor: "pointer", zIndex: 101, display: "flex", alignItems: "center", justifyContent: "center" }}>
            →
          </button>
        </div>
      )}

      <style>{`
        .gallery-grid {
          grid-template-columns: repeat(2, 1fr);
        }
        @media (min-width: 640px) {
          .gallery-grid { grid-template-columns: repeat(3, 1fr); }
        }
        @media (min-width: 1024px) {
          .gallery-grid { grid-template-columns: repeat(4, 1fr); }
        }
        .gallery-item:hover .gallery-overlay { opacity: 1 !important; }
        .gallery-item:hover .gallery-img { transform: scale(1.05); }
        .show-more-btn:hover { background-color: #B5485A !important; color: #FDFAF5 !important; }
      `}</style>
    </section>
  );
}