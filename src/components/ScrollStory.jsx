// ScrollStory — the guided three-scene narrative.
//
// Layout is sticky-chart-left, scrolling-copy-right. The chart pane never
// re-mounts; it is handed a scene id via the `renderChart` prop and decides
// for itself how to transition. The scenes themselves are scrolled past as
// vertical sections on the right.
//
// PLAN.md originally laid out eight scenes (intro, simple story, confound,
// controlled view, consistency, timing, napping, free play). The shipped
// build only ships the three "argument" scenes — simple, confound, residual —
// and leaves the dimension scenes (consistency / timing / napping) to the
// free explorer rather than the guided scroll. The remaining scenes are
// listed as Phase 3 in PLAN.md.
//
// Scroll detection is delegated to scrollama, which fires `onStepEnter` when
// the midpoint of a step (offset: 0.5) crosses the viewport midpoint.
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import scrollama from 'scrollama';
import './ScrollStory.css';

const SCENES = [
  {
    id: 'simple',
    kicker: 'Scene 1',
    title: 'More sleep, higher GPA. On paper.',
    body: 'In 2023, researchers at Carnegie Mellon, the University of Washington, and Notre Dame gave Fitbits to 634 first-year students. For a full semester, every step, every nap, every bedtime was logged. Each dot is one student. The trend line slopes up. Every extra hour of sleep corresponds to about a tenth of a grade point. A small effect, but a real one.',
  },
  {
    id: 'confound',
    kicker: 'Scene 2',
    title: 'But the strong students slept more, too.',
    body: "Color the dots by the GPA students brought into the term. A pattern appears: the students who were already strong also got more sleep. Which raises a question the simple chart can't answer. Is sleep lifting them up, or are prepared students simply the kind of people who sleep?",
  },
  {
    id: 'residual',
    kicker: 'Scene 3',
    title: 'Strip out what they came in with. The lift survives.',
    body: "Now the vertical axis shows term GPA above or below what entering GPA alone predicts. The trend narrows. It doesn't vanish. Even among students who started equally prepared, the ones who slept more outperformed. The effect is smaller than the raw chart suggested. It's also more honest.",
  },
];

export default function ScrollStory({ students, stats, renderChart }) {
  const [activeSceneId, setActiveSceneId] = useState(SCENES[0].id);
  const containerRef = useRef(null);

  useEffect(() => {
    const scroller = scrollama();

    scroller
      .setup({
        step: '.ScrollStory__step',
        offset: 0.5,
        debug: false,
      })
      .onStepEnter((response) => {
        const sceneId = response.element.dataset.sceneId;
        if (sceneId) setActiveSceneId(sceneId);
      });

    const handleResize = () => scroller.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      scroller.destroy();
    };
  }, []);

  // Suppress unused-prop warning while the chart agent's contract relies on these
  // props being forwarded through renderChart. ScrollStory itself doesn't read them.
  void students;
  void stats;

  return (
    <div className="ScrollStory" ref={containerRef}>
      <div className="ScrollStory__sticky">
        <div className="ScrollStory__chartWrap">
          {renderChart(activeSceneId)}
        </div>
      </div>

      <div className="ScrollStory__steps">
        {SCENES.map((scene) => (
          <section
            key={scene.id}
            className={clsx(
              'ScrollStory__step',
              activeSceneId === scene.id && 'is-active'
            )}
            data-scene-id={scene.id}
          >
            <span className="ScrollStory__kicker">{scene.kicker}</span>
            <h2 className="ScrollStory__title">{scene.title}</h2>
            <p className="ScrollStory__body">{scene.body}</p>
          </section>
        ))}
        <div className="ScrollStory__end" aria-hidden="true" />
      </div>
    </div>
  );
}
