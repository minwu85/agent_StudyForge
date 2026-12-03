import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './components/layout/Layout'
import { Assistant } from './pages/Assistant/Assistant'
import { Coding } from './pages/Coding/Coding'
import { Documents } from './pages/Documents/Documents'
import { History } from './pages/History/History'
import { Home } from './pages/Home/Home'
import { Mistakes } from './pages/Mistakes/Mistakes'
import { Progress } from './pages/Progress/Progress'
import { Quiz } from './pages/Quiz/Quiz'
import { QuizSetup } from './pages/QuizSetup/QuizSetup'
import { Results } from './pages/Results/Results'
import { Study } from './pages/Study/Study'
import { Tutor } from './pages/Tutor/Tutor'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/study" element={<Study />} />
          <Route path="/tutor" element={<Tutor />} />
          <Route path="/history" element={<History />} />
          <Route path="/mistakes" element={<Mistakes />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/coding" element={<Coding />} />
          <Route path="/quiz/setup" element={<QuizSetup />} />
          <Route path="/quiz/:quizId" element={<Quiz />} />
          <Route path="/results/:quizId" element={<Results />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
