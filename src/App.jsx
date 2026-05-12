// App shell. Fetches and processes the CSV once on mount, then hands the result
// down to two siblings: ScrollStory (the three-scene guided narrative) and
// Dashboard (the free-explorer below it). Render is gated on the data load so
// downstream components can assume `students` and `stats` are always present.
import { useEffect, useState } from 'react';
import { loadAndProcessData } from './data/processSleepData';
import ScrollStory from './components/ScrollStory';
import StoryScatter from './components/StoryScatter';
import Dashboard from './components/Dashboard';
import './App.css';

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    // `cancelled` guards against a state update after unmount — if the effect
    // is torn down while the fetch is in flight, we want to drop the response.
    let cancelled = false;
    loadAndProcessData()
      .then((result) => {
        if (cancelled) return;
        setData(result);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="loading" role="alert">
        Failed to load data. {String(error.message || error)}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="loading" role="status" aria-live="polite">
        Loading 634 students...
      </div>
    );
  }

  return (
    <div className="app">
      <a href="#main-content" className="skip-link">Skip to content</a>
      <header className="app-header container">
        <h1>How sleep shapes the freshman year</h1>
        <p className="subtitle">634 students. ~45 nights on average. One semester.</p>
      </header>
      <main id="main-content" className="app-main container">
        <ScrollStory
          students={data.students}
          stats={data.stats}
          renderChart={(sceneId) => (
            <StoryScatter scene={sceneId} students={data.students} stats={data.stats} />
          )}
        />
      </main>
      <Dashboard students={data.students} />
    </div>
  );
}
