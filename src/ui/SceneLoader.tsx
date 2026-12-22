/** As many lamps as the garage has over its opening. */
const LAMPS = [0, 1, 2, 3, 4, 5, 6];

/** Where the scene's start has come to: on its way, about to open, held for a reader, opened. */
export type LoaderPhase = 'loading' | 'cue' | 'waiting' | 'open';

const TEXT: Record<LoaderPhase, string> = {
  loading: 'Loading the 3D scene',
  cue: 'Opening the 3D view',
  waiting: 'The 3D view is ready',
  open: 'The 3D view is open',
};

/**
 * The sign that the 3D scene is on its way, shown over the plain resume while the scene loads:
 * seven small lamps on a soft backing at the top of the page, one lit for each stage of the
 * start that has happened (`state/stages.ts`), as the start lamps over the garage light in turn,
 * with "Loading the 3D scene" beside them.
 *
 * When the scene is ready, a visitor who has not touched the page is told it is about to open
 * (`cue`): all seven lamps light and go out together, as the gantry's do, and then the resume
 * gives way. A visitor who is using the resume (`waiting`) keeps it: the sign says the 3D view
 * is ready and offers a button that opens it. Once open, the row fades out with the resume.
 *
 * It is in the page's first render, so it is in the built HTML, but it shows only when the
 * small script in `index.html` has found that the scene will load (`html.scene-loading`): never
 * with JavaScript off, without WebGL, or on the plain page. Under reduced motion the lamps hold
 * still. It takes no room in the layout and covers no text.
 */
export function SceneLoader({
  phase = 'loading',
  onOpen,
}: {
  phase?: LoaderPhase;
  onOpen?: () => void;
}) {
  return (
    <div className={`scene-loader ${phase}`} role="status">
      <span className="scene-loader-lamps" aria-hidden="true">
        {LAMPS.map((i) => (
          <i key={i} />
        ))}
      </span>
      <span className="scene-loader-text">{TEXT[phase]}</span>
      {phase === 'waiting' && (
        <button type="button" className="scene-open" onClick={onOpen}>
          Open
        </button>
      )}
    </div>
  );
}
