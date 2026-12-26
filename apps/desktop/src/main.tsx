import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";
import { App } from "./App";
import { Install, prepare } from "./Install";
import { phone } from "./platform";

if (phone) prepare();

createRoot(document.getElementById("root")!).render(<StrictMode>{phone ? <Install><App /></Install> : <App />}</StrictMode>);
