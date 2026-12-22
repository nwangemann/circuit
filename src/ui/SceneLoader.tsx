/** As many lamps as the garage has over its opening. */
const LAMPS = [0, 1, 2, 3, 4, 5, 6];

/**
 * The sign that the 3D scene is on its way, shown over the plain resume while the scene loads:
 * seven small lamps in the empty band at the top of the page, one lit for each stage of the
 * start that has happened (`state/stages.ts`), as the start lamps over the garage light in turn, with "Loading the 3D scene" beside them. When the scene
 * has drawn (`done`) all seven light and the row fades out with the resume.
 *
 * It is in the page's first render, so it is in the built HTML, but it shows only when the
 * small script in `index.html` has found that the scene will load (`html.scene-loading`): never
 * with JavaScript off, without WebGL, or on the plain page. Under reduced motion the lamps hold
 * still. It takes no room in the layout and covers no text.
 */
export function SceneLoader({ done }: { done: boolean }) {
  return (
    <div className={done ? 'scene-loader done' : 'scene-loader'} role="status">
      <span className="scene-loader-lamps" aria-hidden="true">
        {LAMPS.map((i) => (
          <i key={i} />
        ))}
      </span>
      <span className="scene-loader-text">
        {done ? 'The 3D scene is ready' : 'Loading the 3D scene'}
      </span>
    </div>
  );
}
