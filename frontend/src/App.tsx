import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/layout/Layout";
import { Accounts } from "./pages/Admin/Accounts";
import { Assistant } from "./pages/Assistant/Assistant";
import { Login } from "./pages/Auth/Login";
import { Register } from "./pages/Auth/Register";
import { Coding } from "./pages/Coding/Coding";
import { Documents } from "./pages/Documents/Documents";
import { History } from "./pages/History/History";
import { Home } from "./pages/Home/Home";
import { Messages } from "./pages/Messages/Messages";
import { Mistakes } from "./pages/Mistakes/Mistakes";
import { NotFound } from "./pages/NotFound/NotFound";
import { Plan } from "./pages/Plan/Plan";
import { Profile } from "./pages/Profile/Profile";
import { Progress } from "./pages/Progress/Progress";
import { Quiz } from "./pages/Quiz/Quiz";
import { QuizSetup } from "./pages/QuizSetup/QuizSetup";
import { Results } from "./pages/Results/Results";
import { Placement } from "./pages/Skills/Placement";
import { Settings } from "./pages/Settings/Settings";
import { Skills } from "./pages/Skills/Skills";
import { Study } from "./pages/Study/Study";
import { Topics } from "./pages/Topics/Topics";
import { Tutor } from "./pages/Tutor/Tutor";

/** Every page, without a router around it, so the route table can be tested with a router of the test's choosing. */
export function AppRoutes() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/assistant" element={<Assistant />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/study" element={<Study />} />
            <Route path="/tutor" element={<Tutor />} />
            <Route path="/plan" element={<Plan />} />
            <Route path="/history" element={<History />} />
            <Route path="/mistakes" element={<Mistakes />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/skills" element={<Skills />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/skills/placement" element={<Placement />} />
            <Route path="/coding" element={<Coding />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/admin/users" element={<Accounts />} />
            <Route path="/topics" element={<Topics />} />
            <Route path="/quiz/setup" element={<QuizSetup />} />
            <Route path="/quiz/:quizId" element={<Quiz />} />
            <Route path="/results/:quizId" element={<Results />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
