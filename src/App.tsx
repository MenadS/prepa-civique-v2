import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { Courses, ThemePage } from './pages/Courses';
import { ChapterPage } from './pages/Chapter';
import { RetenirPage } from './pages/Retenir';
import { ReviserHub, ExplorerHub } from './pages/Hubs';
import { FlashcardsPage } from './pages/Flashcards';
import { PracticePage } from './pages/Practice';
import { ExamsPage } from './pages/Exams';
import { ExamRunPage } from './pages/ExamRun';
import { ExamResultPage } from './pages/ExamResult';
import { DailyPage } from './pages/Daily';
import { TimelinePage } from './pages/Timeline';
import { MapsPage } from './pages/Maps';
import { InstitutionsPage } from './pages/Institutions';
import { ProgressPage } from './pages/Progress';
import { SourcesPage } from './pages/Sources';
import { Ensemble } from './pages/collab/Ensemble';
import { NewSession } from './pages/collab/NewSession';
import { SessionPage } from './pages/collab/SessionPage';
import { Scoreboard } from './pages/collab/Scoreboard';
import { Profile } from './pages/collab/Profile';
import { Games, SoloGame } from './pages/collab/Games';
import { Reviser } from './pages/collab/Reviser';
import { NewV3 } from './pages/collab/NewV3';
import { DuoProgress } from './pages/collab/DuoProgress';
import { DuoSituations } from './pages/collab/DuoSituations';
import { SituationsPage } from './pages/Situations';

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="cours" element={<Courses />} />
          <Route path="cours/:themeId" element={<ThemePage />} />
          <Route path="fiche/:chapterId" element={<ChapterPage />} />
          <Route path="retenir" element={<RetenirPage />} />
          <Route path="reviser" element={<ReviserHub />} />
          <Route path="situations" element={<SituationsPage />} />
          <Route path="ensemble" element={<Ensemble />} />
          <Route path="ensemble/nouveau/:kind" element={<NewSession />} />
          <Route path="ensemble/session/:id" element={<SessionPage />} />
          <Route path="ensemble/tableau" element={<Scoreboard />} />
          <Route path="ensemble/reviser" element={<Reviser />} />
          <Route path="ensemble/v3/:kind" element={<NewV3 />} />
          <Route path="ensemble/progression" element={<DuoProgress />} />
          <Route path="ensemble/situations" element={<DuoSituations />} />
          <Route path="profil" element={<Profile />} />
          <Route path="jeux" element={<Games />} />
          <Route path="jeux/:kind" element={<SoloGame />} />
          <Route path="explorer" element={<ExplorerHub />} />
          <Route path="flashcards" element={<FlashcardsPage />} />
          <Route path="entrainement" element={<PracticePage />} />
          <Route path="examens" element={<ExamsPage />} />
          <Route path="examen/:examId" element={<ExamRunPage />} />
          <Route path="resultat/:resultId" element={<ExamResultPage />} />
          <Route path="revision-du-jour" element={<DailyPage />} />
          <Route path="frise" element={<TimelinePage />} />
          <Route path="cartes" element={<MapsPage />} />
          <Route path="institutions" element={<InstitutionsPage />} />
          <Route path="progression" element={<ProgressPage />} />
          <Route path="sources" element={<SourcesPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
