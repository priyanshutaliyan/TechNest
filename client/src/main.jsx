import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import "@fontsource-variable/inter";
import "@fontsource/jetbrains-mono";
import "./style.css";
import App from "./App";
class Boundary extends React.Component {
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state?.error ? (
      <a href="/">Something went wrong. Return home</a>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")).render(
  <Boundary>
    <BrowserRouter>
      <App />
      <Toaster />
    </BrowserRouter>
  </Boundary>,
);
