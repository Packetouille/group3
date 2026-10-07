import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router";
import { MissingSettings } from "./components/layout/MissingSettings";
import { missingEnv } from "./lib/env";
import "./index.css";

const root = createRoot(document.getElementById("root")!);

if (missingEnv.length) {
  root.render(
    <StrictMode>
      <MissingSettings />
    </StrictMode>
  );
} else {
  // Loaded only now, because creating the Supabase client fails without the settings.
  const [{ default: App }, { store }] = await Promise.all([import("./App"), import("./store")]);
  root.render(
    <StrictMode>
      <Provider store={store}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </Provider>
    </StrictMode>
  );
}
