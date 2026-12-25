import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/layout/Layout";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { Login } from "./pages/Auth/Login";
import { Register } from "./pages/Auth/Register";
import { Home } from "./pages/Home/Home";
import {
  Accounts,
  Assistant,
  Coding,
  Documents,
  History,
  Messages,
  Mistakes,
  NotFound,
  Placement,
  Plan,
  Profile,
  Progress,
  Quiz,
  QuizSetup,
  Results,
  Settings,
  Skills,
  Study,
  Topics,
  Tutor,
} from "./pages/lazyPages";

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
    <ErrorBoundary>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
