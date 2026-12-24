"use client";

import { ArticleCover } from "@/components/article-cover";
import { SanityImage } from "@/components/sanity-image";
import { youtubePlayerSrc, youtubeThumbnail } from "@/lib/embeds";
import { isSanityImage } from "@/sanity/lib/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

type ArticleMediaProps = {
  title: string;
  tags: string[];
  slug: string;
  image?: string | null;
  videoUrl?: string | null;
  live?: boolean;
  liveYoutubeUrl?: string | null;
  priority?: boolean;
  className?: string;
};

type RegistryEntry = {
  id: string;
  pause: () => void;
};

const registry = new Set<RegistryEntry>();

function claimPlayback(entry: RegistryEntry) {
  for (const other of registry) {
    if (other.id !== entry.id) other.pause();
  }
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M8 5.14v13.72L19 12 8 5.14Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M6 5h4v14H6V5Zm8 0h4v14h-4V5Z" />
    </svg>
  );
}

function FullscreenIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
      />
    </svg>
  );
}

function MediaShell({
  className,
  live,
  children,
  playing,
  onToggle,
  onFullscreen,
  showCenter,
}: {
  className?: string;
  live?: boolean;
  children: ReactNode;
  playing: boolean;
  onToggle: () => void;
  onFullscreen: () => void;
  showCenter: boolean;
}) {
  return (
    <div className={`article-media${live ? " is-live" : ""}${className ? ` ${className}` : ""}`}>
      {children}
      {live ? <span className="article-media-live">Live</span> : null}
      {showCenter ? (
        <button
          type="button"
          className="article-media-toggle"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onToggle();
          }}
          aria-label={playing ? "Pause" : "Lecture"}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
      ) : null}
      <button
        type="button"
        className="article-media-fs"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onFullscreen();
        }}
        aria-label="Plein écran"
      >
        <FullscreenIcon />
      </button>
    </div>
  );
}

function FileVideo({
  src,
  className,
  liveAuto,
}: {
  src: string;
  className?: string;
  liveAuto?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLVideoElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(Boolean(liveAuto));

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const entry: RegistryEntry = {
      id,
      pause: () => {
        video.pause();
        video.muted = true;
        setPlaying(false);
      },
    };
    registry.add(entry);
    return () => {
      registry.delete(entry);
    };
  }, [id]);

  useEffect(() => {
    const video = ref.current;
    if (!video || !liveAuto) return;
    claimPlayback({
      id,
      pause: () => {
        video.pause();
        video.muted = true;
        setPlaying(false);
      },
    });
    video.muted = false;
    void video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, [id, liveAuto]);

  const toggle = () => {
    const video = ref.current;
    if (!video) return;
    if (video.paused) {
      claimPlayback({
        id,
        pause: () => {
          video.pause();
          video.muted = true;
          setPlaying(false);
        },
      });
      video.muted = false;
      void video.play().then(() => setPlaying(true)).catch(() => undefined);
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  const fullscreen = () => {
    const node = shellRef.current;
    if (!node) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void node.requestFullscreen();
  };

  return (
    <div ref={shellRef} className="article-media-shell">
      <MediaShell className={className} playing={playing} onToggle={toggle} onFullscreen={fullscreen} showCenter>
        <video ref={ref} src={src} playsInline preload="metadata" muted={!liveAuto} loop={false} />
      </MediaShell>
    </div>
  );
}

function YoutubeLive({
  url,
  className,
}: {
  url: string;
  className?: string;
}) {
  const id = useId();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const src = youtubePlayerSrc(url, { autoplay: true, muted: false, live: true });

  useEffect(() => {
    if (!src) return;
    const entry: RegistryEntry = {
      id,
      pause: () => {
        frameRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
          "https://www.youtube-nocookie.com",
        );
      },
    };
    registry.add(entry);
    claimPlayback(entry);
    return () => {
      registry.delete(entry);
    };
  }, [id, src]);

  if (!src) return null;

  return (
    <div className={`article-media-shell article-media is-live${className ? ` ${className}` : ""}`}>
      <span className="article-media-live">Live</span>
      <iframe
        ref={frameRef}
        src={src}
        title="Live YouTube"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
      />
    </div>
  );
}

/** Vidéo YouTube ordinaire : la couverture d'abord, le lecteur seulement au clic. */
function YoutubeVideo({
  src,
  title,
  className,
  children,
}: {
  src: string;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const entry: RegistryEntry = { id, pause: () => setPlaying(false) };
    registry.add(entry);
    return () => {
      registry.delete(entry);
    };
  }, [id]);

  return (
    <div className={`article-media-shell article-media${className ? ` ${className}` : ""}`}>
      {playing ? (
        <iframe
          src={src}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          allowFullScreen
        />
      ) : (
        <>
          {children}
          <button
            type="button"
            className="article-media-toggle"
            onClick={() => {
              claimPlayback({ id, pause: () => setPlaying(false) });
              setPlaying(true);
            }}
            aria-label={`Lire la vidéo : ${title}`}
          >
            <PlayIcon />
          </button>
        </>
      )}
    </div>
  );
}

export function ArticleMedia({
  title,
  tags,
  slug,
  image,
  videoUrl,
  live,
  liveYoutubeUrl,
  priority,
  className,
}: ArticleMediaProps) {
  if (live && liveYoutubeUrl) {
    return <YoutubeLive url={liveYoutubeUrl} className={className} />;
  }
  if (videoUrl) {
    return <FileVideo src={videoUrl} className={className} />;
  }
  const youtube = liveYoutubeUrl ? youtubePlayerSrc(liveYoutubeUrl, { autoplay: true, muted: false }) : null;
  if (liveYoutubeUrl && youtube) {
    return (
      <YoutubeVideo src={youtube} title={title} className={className}>
        <Cover
          title={title}
          tags={tags}
          slug={slug}
          image={image || youtubeThumbnail(liveYoutubeUrl)}
          priority={priority}
        />
      </YoutubeVideo>
    );
  }
  return <Cover title={title} tags={tags} slug={slug} image={image} priority={priority} className={className} />;
}

function Cover({
  title,
  tags,
  slug,
  image,
  priority,
  className,
}: Pick<ArticleMediaProps, "title" | "tags" | "slug" | "image" | "priority" | "className">) {
  if (image) {
    if (isSanityImage(image)) {
      return <SanityImage src={image} alt="" priority={priority} fill className={className ?? "object-cover"} />;
    }
    return (
      <img
        src={image}
        alt=""
        className={className}
        {...(priority ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
      />
    );
  }
  return <ArticleCover title={title} tags={tags} slug={slug} />;
}
