/** As many lamps as the garage has over its opening. */
const LAMPS = [0, 1, 2, 3, 4, 5, 6];

/**
 * Where the scene's start has come to: on its way, still on its way at 4 s (`words`) and at
 * 10 s (`choice`), about to open, held for a reader, opened; or offered and not fetched, or failed.
 */
export type LoaderPhase =
  'loading' | 'words' | 'choice' | 'cue' | 'waiting' | 'open' | 'offer' | 'failed';

const TEXT: Record<LoaderPhase, string> = {
  loading: 'Loading the 3D scene',
  words: 'Loading the 3D scene. The resume below is complete and ready to read.',
  choice: 'Still loading the 3D view.',
  cue: 'Opening the 3D view',
  waiting: 'The 3D view is ready',
  open: 'The 3D view is open',
  // The button says it all.
  offer: '',
  failed: 'The 3D view did not load. The resume below is complete.',
};

/** The one thing the sign's button does in a phase that has one. */
const BUTTON: Partial<Record<LoaderPhase, string>> = {
  choice: 'Keep waiting',
  waiting: 'Open',
  offer: 'Load the 3D view, about 300 KB',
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
 * A long wait is given words: at 4 s the sign says the resume below is whole and can be read
 * meanwhile, and at 10 s it offers to keep waiting or to stay on the plain page. A start that
 * fails, or stops for 30 s, leaves one line saying so. For a visitor who has asked the browser
 * to save data, or on a very slow connection, the sign is an offer: nothing of the scene is
 * fetched until its button is pressed.
 *
 * It is in the page's first render, so it is in the built HTML, but it shows only when the
 * small script in `index.html` has found that the scene will load (`html.scene-loading`): never
 * with JavaScript off, without WebGL, or on the plain page. Under reduced motion the lamps hold
 * still. It takes no room in the layout and covers no text.
 */
export function SceneLoader({
  phase = 'loading',
  onAct,
}: {
  phase?: LoaderPhase;
  onAct?: () => void;
}) {
  const button = BUTTON[phase];
  return (
    <div className={`scene-loader ${phase}`} role="status">
      <span className="scene-loader-lamps" aria-hidden="true">
        {LAMPS.map((i) => (
          <i key={i} />
        ))}
      </span>
      {TEXT[phase] && <span className="scene-loader-text">{TEXT[phase]}</span>}
      {button && (
        <button type="button" className="scene-open" onClick={onAct}>
          {button}
        </button>
      )}
      {phase === 'choice' && <a href="?plain">Stay on the plain page</a>}
    </div>
  );
}
