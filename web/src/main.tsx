import "./styles.css";

import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider, createBrowserRouter } from "react-router";

import { Shell } from "./components/Shell";
import AskPage from "./pages/Ask";

const Library = lazy(() => import("./pages/Library"));
const DocumentPage = lazy(() => import("./pages/Document"));
const Quality = lazy(() => import("./pages/Quality"));
const HowItWorks = lazy(() => import("./pages/HowItWorks"));

function NotFound() {
  return (
    <div className="mx-auto max-w-[640px] px-4 py-24 text-center">
      <p className="text-[20px] font-semibold text-ink">This page doesn’t exist.</p>
      <a href="/" className="mt-3 inline-block font-semibold text-accent">Ask a question instead</a>
    </div>
  );
}

const wrap = (el: React.ReactNode) => <Suspense fallback={<div className="min-h-[60vh]" />}>{el}</Suspense>;

const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: "/", element: <AskPage /> },
      { path: "/library", element: wrap(<Library />) },
      { path: "/library/:id", element: wrap(<DocumentPage />) },
      { path: "/quality", element: wrap(<Quality />) },
      { path: "/how-it-works", element: wrap(<HowItWorks />) },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
