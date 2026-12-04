import React from "react";
import { scopeStylesheet } from "./scopedStyle";

type ClipStyleWrapperProps = {
  scopeId: string;
  customCss?: string;
  children: React.ReactNode;
};

/** Envuelve cualquier clip y aplica CSS personalizado con scope seguro */
export const ClipStyleWrapper: React.FC<ClipStyleWrapperProps> = ({
  scopeId,
  customCss,
  children,
}) => {
  const css = customCss?.trim();
  if (!css) return <>{children}</>;

  return (
    <div
      data-clip-scope={scopeId}
      className="ae-styled-root"
      style={{ width: "100%", height: "100%", position: "relative" }}
    >
      <style dangerouslySetInnerHTML={{ __html: scopeStylesheet(css, scopeId, { important: true }) }} />
      {children}
    </div>
  );
};
