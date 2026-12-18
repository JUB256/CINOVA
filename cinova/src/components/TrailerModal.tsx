import { ExternalLink } from 'lucide-react';
import { Modal } from './Modal';
import { getYouTubeId } from '../lib/utils';

export function TrailerModal({ open, onClose, title, trailerUrl }: { open: boolean; onClose: () => void; title: string; trailerUrl: string | null }) {
  const youtubeId = getYouTubeId(trailerUrl);
  return (
    <Modal open={open} onClose={onClose} title={`${title} — Trailer`} eyebrow="Official trailer" size="full">
      <div className="bg-black">
        {youtubeId ? (
          <div className="aspect-video w-full">
            <iframe
              key={`${youtubeId}-${open}`}
              src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0&modestbranding=1`}
              title={`${title} trailer`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-4 p-8 text-center">
            <p className="text-sm text-neutral-400">This trailer is hosted outside YouTube and opens in a new tab.</p>
            {trailerUrl && (
              <a href={trailerUrl} target="_blank" rel="noreferrer noopener" className="btn btn-primary">
                Open trailer <ExternalLink size={16} />
              </a>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
