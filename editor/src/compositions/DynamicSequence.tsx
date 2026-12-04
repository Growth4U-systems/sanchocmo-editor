import React, { useMemo } from "react";
import { AbsoluteFill, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { BrandIntro } from "../components/brand/BrandIntro";
import { BrandOutro } from "../components/brand/BrandOutro";
import { Watermark } from "../components/brand/Watermark";
import { TituloAnimado } from "../components/motion/TituloAnimado";
import { LowerThird } from "../components/motion/LowerThird";
import { TextOverlay } from "../components/motion/TextOverlay";
import { TypewriterText } from "../components/motion/TypewriterText";
import { CountUp } from "../components/motion/CountUp";
import { DuckedAudioTrack } from "../components/motion/DuckedAudioTrack";
import { EffectLayer } from "../effects/EffectLayer";
import { motionStateAt, resolveMotionProps } from "../registry/aiMotion";
import { readClipEffects } from "../effects/registry";
import { ImageOverlay } from "../components/motion/ImageOverlay";
import { ColorBackground } from "../components/motion/ColorBackground";
import { TextBox } from "../components/motion/TextBox";
import { Shape } from "../components/motion/Shape";
import { Sticker } from "../components/motion/Sticker";
import { StatBar } from "../components/motion/StatBar";
import { CallToAction } from "../components/motion/CallToAction";
import { Countdown } from "../components/motion/Countdown";
import { CustomOverlay } from "../components/motion/CustomOverlay";
import { QuoteBlock } from "../components/motion/QuoteBlock";
import { BulletList } from "../components/motion/BulletList";
import { StepList } from "../components/motion/StepList";
import { Badge } from "../components/motion/Badge";
import { CompareCard } from "../components/motion/CompareCard";
import { PriceCard } from "../components/motion/PriceCard";
import { IconRow } from "../components/motion/IconRow";
import { ProfileCard } from "../components/motion/ProfileCard";
import { BarChart } from "../components/motion/BarChart";
import { LineChart } from "../components/motion/LineChart";
import { PieChart } from "../components/motion/PieChart";
import { DonutChart } from "../components/motion/DonutChart";
import { AreaChart } from "../components/motion/AreaChart";
import { CircularProgress } from "../components/motion/CircularProgress";
import { ProgressBars } from "../components/motion/ProgressBars";
import { NoiseGrain } from "../components/motion/NoiseGrain";
import { FilmBurn } from "../components/motion/FilmBurn";
import { VignettePulse } from "../components/motion/VignettePulse";
import { SpotlightReveal } from "../components/motion/SpotlightReveal";
import { Starfield } from "../components/motion/Starfield";
import { PopText, BounceText, GlitchTextBlock, TextHighlight } from "../components/motion/AnimatedTextBlocks";
import { LogoReveal, ChapterTitle } from "../components/motion/LogoAndChapter";
import { AlertBanner } from "../components/motion/AlertBanner";
import { MilestoneTimeline } from "../components/motion/MilestoneTimeline";
import { ModuleCard } from "../components/motion/ModuleCard";
import { FreeBlock } from "../components/motion/FreeBlock";
import { ClipStyleWrapper } from "../components/motion/ClipStyleWrapper";
import { BrandProvider, type BrandOverrides } from "../brand/BrandContext";
import { FadeTransition } from "../components/transitions/FadeTransition";
import { GlitchTransition } from "../components/transitions/GlitchTransition";
import { SlideTransition } from "../components/transitions/SlideTransition";
import { ZoomTransition } from "../components/transitions/ZoomTransition";
import { BlurTransition } from "../components/transitions/BlurTransition";
import { WipeTransition } from "../components/transitions/WipeTransition";
import { PixelTransition } from "../components/transitions/PixelTransition";
import { BlindsTransition } from "../components/transitions/BlindsTransition";
import { ClockWipeTransition } from "../components/transitions/ClockWipeTransition";
import { IrisTransition } from "../components/transitions/IrisTransition";
import { PushTransition } from "../components/transitions/PushTransition";
import { DipBlackTransition } from "../components/transitions/DipBlackTransition";
import { getRenderTransform, normalizeClipProps } from "./normalizeClipsForRender";
import { resolveTransformAtFrame, type ClipAnimations } from "./keyframeResolve";
import { supportsTransform } from "../registry/transforms";
import { clipEffectiveCssProp } from "../registry/freeblockDefaults";
import { clipTypography } from "../components/motion/clipTypography";
import { htmlOverrideForRender } from "../registry/clipHtmlPreview";
import { readZooms, zoomAt } from "./videoZoom";
import { REAL_TRANSITIONS, RealTransition, type RealTransitionKind } from "../components/transitions/RealTransition";
import { WordCaptions } from "../components/motion/WordCaptions";

export type ClipType =
  | "video" | "intro" | "outro"
  | "text" | "lowerthird" | "overlay" | "wordcaptions"
  | "watermark" | "countup" | "typewriter"
  | "transition" | "audio"
  | "imageoverlay" | "colorbg"
  | "custom"
  | "textbox" | "shape" | "sticker"
  | "statbar" | "cta" | "countdown"
  | "quote" | "bulletlist" | "steps" | "badge"
  | "compare" | "pricing" | "iconrow"
  | "profile" | "barchart" | "alert"
  | "linechart" | "piechart" | "donutchart" | "areachart"
  | "circularprogress" | "progressbars"
  | "noisefx" | "filmburn" | "vignette" | "spotlight" | "starfield"
  | "poptext" | "bouncetext" | "glitchtext" | "texthighlight"
  | "logoreveal" | "chaptertitle"
  | "milestones" | "modulecard"
  | "freeblock";

export type ClipTransform = {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  lockAspect: boolean;
};

export type { ClipAnimations };

export type Clip = {
  id: string;
  type: ClipType;
  track: number;
  startFrame: number;
  durationFrames: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  props: Record<string, any>;
  locked?: boolean;
  zIndex?: number;
  transform?: ClipTransform;
  animations?: ClipAnimations;
};

export type DynamicSequenceProps = {
  clips: Clip[];
  totalFrames: number;
  /** Marca del usuario (nombre, logo, colores) — ver src/brand/BrandContext */
  brand?: BrandOverrides | null;
};

const VideoPlaceholder: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "#0F172A",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    <div
      style={{
        width: 80,
        height: 80,
        border: "3px solid rgba(34,211,238,0.25)",
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: 0,
          height: 0,
          borderTop: "16px solid transparent",
          borderBottom: "16px solid transparent",
          borderLeft: "28px solid rgba(34,211,238,0.3)",
          marginLeft: 6,
        }}
      />
    </div>
  </AbsoluteFill>
);

/** Acerca la imagen del vídeo según los tramos de zoom del clip (sin tramos, no añade nada). */
function VideoZoomLayer({ zooms: raw, children }: { zooms: unknown; children: React.ReactNode }) {
  const frame = useCurrentFrame();
  const zooms = useMemo(() => readZooms(raw), [raw]);
  if (!zooms.length) return <>{children}</>;
  const { scale, x, y } = zoomAt(zooms, frame);
  return (
    <div style={{ width: "100%", height: "100%", overflow: "hidden" }}>
      <div style={{ width: "100%", height: "100%", transform: `scale(${scale.toFixed(4)})`, transformOrigin: `${x}% ${y}%` }}>{children}</div>
    </div>
  );
}

function TransformLayer({ clip, transform, children }: { clip: Clip; transform: ClipTransform; children: React.ReactNode }) {
  const localFrame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const t = resolveTransformAtFrame(clip, transform, localFrame, fps);

  let wPct = t.w;
  let hPct = t.h;
  if (t.lockAspect && width > 0 && height > 0 && t.w > 0 && t.h > 0) {
    // Mantiene la proporción w:h definida en el transform (no siempre 1:1: un
    // watermark en pill es 18:12, un sticker/countdown circular es 1:1) al
    // convertir de porcentajes (de ancho y alto por separado, que distorsionan
    // la proporción cuando el lienzo no es cuadrado) a una caja en píxeles.
    const wPx = (t.w / 100) * width;
    const hPx = (t.h / 100) * height;
    const targetRatio = t.w / t.h;
    const currentRatio = wPx / hPx;
    const [boxWPx, boxHPx] = currentRatio > targetRatio
      ? [hPx * targetRatio, hPx]
      : [wPx, wPx / targetRatio];
    wPct = (boxWPx / width) * 100;
    hPct = (boxHPx / height) * 100;
  }

  // Entrada/salida declaradas en props (entrada/salida/delayEntrada…): animan el
  // contenido del box sin tocar su geometría — cualquier tipo de clip las soporta.
  const motion = resolveMotionProps(clip.props);
  const motionState = motion
    ? motionStateAt(motion, localFrame, clip.durationFrames, fps)
    : null;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: `${t.x}%`,
          top: `${t.y}%`,
          width: `${wPct}%`,
          height: `${hPct}%`,
          transform: `translate(-50%, -50%) rotate(${t.rotation}deg)`,
          opacity: t.opacity,
          overflow: "hidden",
        }}
      >
        {motionState ? (
          <div style={{ width: "100%", height: "100%", opacity: motionState.opacity, transform: motionState.transform, willChange: "transform" }}>
            {children}
          </div>
        ) : children}
      </div>
    </AbsoluteFill>
  );
}

function clipEffectiveCss(p: Record<string, unknown>): string {
  return clipEffectiveCssProp(p);
}

function ClipRendererInner({ clip, allClips }: { clip: Clip; allClips: Clip[] }) {
  const p = clip.props;
  const typo = clipTypography(p);

  const htmlOverride = htmlOverrideForRender(clip.type, p);
  if (htmlOverride) {
    return (
      <FreeBlock
        html={htmlOverride}
        editable={p.editable}
        css={String(p.css ?? "")}
        texto={String(p.texto ?? "")}
        scopeId={clip.id}
        alineacion={(p.alineacion as "left" | "center" | "right") ?? "center"}
        fontFamily={p.fontFamily as string | undefined}
        animacion={p.animacion as string | undefined}
        layers={p.layers}
        sinMargen={p.sinMargen === true}
      />
    );
  }

  switch (clip.type) {
    case "video": {
      const videoSrc = String(p.src || p.serverSrc || "");
      const inner = videoSrc ? (
        <OffthreadVideo
          src={videoSrc}
          startFrom={Math.round((p.startAt ?? 0) * 30)}
          playbackRate={Math.min(4, Math.max(0.25, Number(p.playbackRate) || 1))}
          volume={p.muted ? 0 : (p.volume ?? 1)}
          muted={!!p.muted}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <VideoPlaceholder />
      );
      return (
        <EffectLayer {...readClipEffects(p)}>
          <VideoZoomLayer zooms={p.zooms}>{inner}</VideoZoomLayer>
        </EffectLayer>
      );
    }
    case "intro":
      return <BrandIntro mostrarTagline={p.mostrarTagline ?? true} />;
    case "outro":
      return <BrandOutro urlWeb={p.urlWeb ?? ""} textoCta={p.textoCta ?? ""} />;
    case "text":
      return (
        <TituloAnimado
          title={p.titulo ?? ""}
          subtitle={p.subtitulo ?? ""}
          position={p.posicion ?? "center"}
          colorScheme={p.tema ?? "dark"}
          colorTitulo={p.colorTitulo}
          colorSubtitulo={p.colorSubtitulo}
          colorBarra={p.colorBarra}
          colorFondo={p.colorFondo}
          fontSizeTitulo={p.fontSizeTitulo}
          fontSizeSubtitulo={p.fontSizeSubtitulo}
          {...typo}
        />
      );
    case "lowerthird":
      return (
        <LowerThird
          name={p.nombre ?? ""}
          role={p.cargo ?? ""}
          posicion={p.posicion ?? "bottom"}
          colorBarra={p.colorBarra}
          colorFondo={p.colorFondo}
          colorNombre={p.colorNombre}
          colorCargo={p.colorCargo}
          tamanioNombre={p.tamanioNombre}
          {...typo}
        />
      );
    case "overlay":
      return (
        <TextOverlay
          text={p.texto ?? ""}
          accentWord={p.acento ?? ""}
          posicion={p.posicion ?? "center"}
          alineacion={p.alineacion ?? "center"}
          colorTexto={p.colorTexto}
          colorBorde={p.colorBorde}
          colorFondo={p.colorFondo}
          {...typo}
        />
      );
    case "wordcaptions":
      return (
        <WordCaptions
          words={p.words}
          timeOrigin={typeof p._captionTimeOrigin === "number" ? p._captionTimeOrigin : Number(p._captionSourceStart) || 0}
          rate={typeof p._captionRate === "number" ? p._captionRate : 1}
          maxPalabras={p.maxPalabras}
          maxCaracteres={p.maxCaracteres}
          tamano={p.tamano}
          mayusculas={p.mayusculas}
          colorTexto={p.colorTexto}
          colorActivo={p.colorActivo}
          colorEnfasis={p.colorEnfasis}
          fondo={p.fondo}
          resalte={p.resalte}
          fontFamily={p.fontFamily as string | undefined}
        />
      );
    case "watermark":
      return <Watermark />;
    case "countup":
      return (
        <CountUp
          from={p.from ?? 0}
          to={p.to ?? 100}
          suffix={p.suffix ?? ""}
          prefix={p.prefix ?? ""}
          decimals={p.decimals ?? 0}
          label={p.label ?? ""}
          colorNumero={p.colorNumero}
          colorLabel={p.colorLabel}
          fontSizeNumero={p.fontSizeNumero}
          colorFondo={p.colorFondo}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "typewriter":
      return (
        <TypewriterText
          text={p.text ?? ""}
          showCursor={p.showCursor ?? true}
          velocidad={p.velocidad ?? 30}
          color={p.color}
          colorCursor={p.colorCursor}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "transition": {
      const transitionMap = {
        fade: FadeTransition,
        glitch: GlitchTransition,
        slide: SlideTransition,
        zoom: ZoomTransition,
        blur: BlurTransition,
        wipe: WipeTransition,
        pixel: PixelTransition,
        blinds: BlindsTransition,
        clock: ClockWipeTransition,
        iris: IrisTransition,
        push: PushTransition,
        dipblack: DipBlackTransition,
      } as const;
      // Transiciones reales: mezclan los dos planos de vídeo vinculados al corte.
      // Si no son dos vídeos (o falta alguno), se queda en un fundido clásico.
      if ((REAL_TRANSITIONS as readonly string[]).includes(String(p.subtipo))) {
        const outgoing = allClips.find(c => c.id === p._leftClipId);
        const incoming = allClips.find(c => c.id === p._rightClipId);
        if (outgoing?.type === "video" && incoming?.type === "video") {
          return <RealTransition kind={p.subtipo as RealTransitionKind} start={clip.startFrame} durationInFrames={clip.durationFrames} outgoing={outgoing} incoming={incoming} />;
        }
      }
      const TransComp = transitionMap[(p.subtipo as keyof typeof transitionMap) ?? "fade"] ?? FadeTransition;
      return <TransComp durationInFrames={clip.durationFrames} color={p.color} direction={p.direction} />;
    }
    case "audio":
      return p.src ? (
        <DuckedAudioTrack
          clip={clip}
          allClips={allClips}
          src={p.src}
          volume={p.muted ? 0 : (p.volume ?? 1)}
          startFrom={p.startAt ?? 0}
          fadeIn={p.fadeIn ?? 0}
          fadeOut={p.fadeOut ?? 0}
        />
      ) : null;
    case "imageoverlay":
      return p.src ? (
        <EffectLayer {...readClipEffects(p)}>
          <ImageOverlay
            src={p.src}
            opacidad={p.opacidad ?? 1}
            animacion={p.animacion ?? "fade"}
            objectFit={p.objectFit ?? "contain"}
            kenScale={p.kenScale ?? 1.18}
            kenX={p.kenX ?? -4}
            kenY={p.kenY ?? -3}
          />
        </EffectLayer>
      ) : null;
    case "colorbg":
      return (
        <ColorBackground
          color={p.color}
          color2={p.color2}
          angulo={p.angulo ?? 180}
          opacidad={p.opacidad ?? 1}
        />
      );
    case "custom":
      return (
        <CustomOverlay
          texto={p.texto ?? ""}
          color={p.color ?? "#F8FAFC"}
          fondo={p.fondo ?? "rgba(22,22,26,0.85)"}
          alineacion={p.alineacion ?? "center"}
          posicion={p.posicion ?? "center"}
          negrita={p.negrita ?? true}
          bordeColor={p.bordeColor ?? "#22D3EE"}
          {...typo}
        />
      );
    case "textbox":
      return (
        <TextBox
          texto={p.texto}
          color={p.color}
          colorFondo={p.colorFondo}
          alineacion={p.alineacion}
          negrita={p.negrita}
          cursiva={p.cursiva}
          bordeColor={p.bordeColor}
          bordeGrosor={p.bordeGrosor}
          bordeRadio={p.bordeRadio}
          paddingH={p.paddingH}
          paddingV={p.paddingV}
          letterSpacing={p.letterSpacing}
          lineHeight={p.lineHeight}
          posicion={p.posicion ?? "center"}
          posicionH={p.posicionH ?? "center"}
          fadeIn={p.fadeIn ?? true}
          sombra={p.sombra}
          {...typo}
        />
      );
    case "shape":
      return (
        <Shape
          tipo={p.tipo}
          colorRelleno={p.colorRelleno}
          colorBorde={p.colorBorde}
          grosorBorde={p.grosorBorde}
          bordeRadio={p.bordeRadio}
          opacidad={p.opacidad}
          grosorLinea={p.grosorLinea}
          orientacion={p.orientacion}
          fadeIn={p.fadeIn ?? true}
        />
      );
    case "sticker":
      return (
        <Sticker
          emoji={p.emoji}
          escala={p.escala}
          animacion={p.animacion}
          colorFondo={p.colorFondo}
          bordeRadio={p.bordeRadio}
          paddingFondo={p.paddingFondo}
          {...typo}
        />
      );
    case "statbar":
      return (
        <StatBar
          label={p.label}
          valor={p.valor}
          maximo={p.maximo}
          sufijo={p.sufijo}
          colorBarra={p.colorBarra}
          colorFondo={p.colorFondo}
          colorTexto={p.colorTexto}
          mostrarPorcentaje={p.mostrarPorcentaje ?? true}
          bordeRadio={p.bordeRadio}
          animacion={p.animacion ?? "fill"}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "cta":
      return (
        <CallToAction
          titulo={p.titulo}
          subtitulo={p.subtitulo}
          boton={p.boton}
          emoji={p.emoji}
          colorFondo={p.colorFondo}
          colorBoton={p.colorBoton}
          colorTextoBoton={p.colorTextoBoton}
          colorTitulo={p.colorTitulo}
          colorSubtitulo={p.colorSubtitulo}
          estilo={p.estilo ?? "pill"}
          posicion={p.posicion ?? "bottom"}
          {...typo}
        />
      );
    case "countdown":
      return (
        <Countdown
          desde={p.desde}
          label={p.label}
          colorNumero={p.colorNumero}
          colorCirculo={p.colorCirculo}
          colorFondo={p.colorFondo}
          mostrarCirculo={p.mostrarCirculo ?? true}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "quote":
      return (
        <QuoteBlock
          texto={p.texto}
          autor={p.autor}
          colorTexto={p.colorTexto}
          colorAutor={p.colorAutor}
          colorComillas={p.colorComillas}
          colorFondo={p.colorFondo}
          colorBorde={p.colorBorde}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "bulletlist":
      return (
        <BulletList
          titulo={p.titulo}
          items={p.items}
          colorTexto={p.colorTexto}
          colorBullet={p.colorBullet}
          colorTitulo={p.colorTitulo}
          colorFondo={p.colorFondo}
          icono={p.icono}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "steps":
      return (
        <StepList
          titulo={p.titulo}
          items={p.items}
          colorTexto={p.colorTexto}
          colorNumero={p.colorNumero}
          colorNumeroFondo={p.colorNumeroFondo}
          colorTitulo={p.colorTitulo}
          colorFondo={p.colorFondo}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "badge":
      return (
        <Badge
          texto={p.texto}
          emoji={p.emoji}
          estilo={p.estilo ?? "solid"}
          tamano={p.tamano ?? "md"}
          colorFondo={p.colorFondo}
          colorTexto={p.colorTexto}
          colorBorde={p.colorBorde}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "compare":
      return (
        <CompareCard
          etiquetaAntes={p.etiquetaAntes}
          etiquetaDespues={p.etiquetaDespues}
          textoAntes={p.textoAntes}
          textoDespues={p.textoDespues}
          colorAntes={p.colorAntes}
          colorDespues={p.colorDespues}
          colorTexto={p.colorTexto}
          colorFondo={p.colorFondo}
          colorVs={p.colorVs}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "pricing":
      return (
        <PriceCard
          titulo={p.titulo}
          precio={p.precio}
          periodo={p.periodo}
          subtitulo={p.subtitulo}
          items={p.items}
          boton={p.boton}
          destacado={p.destacado ?? true}
          colorFondo={p.colorFondo}
          colorPrecio={p.colorPrecio}
          colorTitulo={p.colorTitulo}
          colorBorde={p.colorBorde}
          colorBoton={p.colorBoton}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "iconrow":
      return (
        <IconRow
          titulo={p.titulo}
          items={p.items}
          layout={p.layout ?? "row"}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          animacion={p.animacion ?? "pop"}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "profile":
      return (
        <ProfileCard
          nombre={p.nombre}
          cargo={p.cargo}
          bio={p.bio}
          avatarUrl={p.avatarUrl}
          iniciales={p.iniciales}
          emoji={p.emoji}
          layout={p.layout ?? "horizontal"}
          colorFondo={p.colorFondo}
          colorNombre={p.colorNombre}
          colorCargo={p.colorCargo}
          colorBio={p.colorBio}
          colorAvatar={p.colorAvatar}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "barchart":
      return (
        <BarChart
          titulo={p.titulo}
          datos={p.datos}
          sufijo={p.sufijo}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          colorBarras={p.colorBarras}
          mostrarValores={p.mostrarValores ?? true}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "linechart":
      return (
        <LineChart
          titulo={p.titulo}
          datos={p.datos}
          sufijo={p.sufijo}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          colorLinea={p.colorLinea}
          mostrarPuntos={p.mostrarPuntos ?? true}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "piechart":
      return (
        <PieChart
          titulo={p.titulo}
          datos={p.datos}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          mostrarLeyenda={p.mostrarLeyenda ?? true}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "donutchart":
      return (
        <DonutChart
          titulo={p.titulo}
          datos={p.datos}
          metricaCentro={p.metricaCentro}
          labelCentro={p.labelCentro}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          colorAnillo={p.colorAnillo}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "areachart":
      return (
        <AreaChart
          titulo={p.titulo}
          datos={p.datos}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          colorArea={p.colorArea}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "circularprogress":
      return (
        <CircularProgress
          titulo={p.titulo}
          valor={p.valor}
          sufijo={p.sufijo}
          label={p.label}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          colorAnillo={p.colorAnillo}
          colorTrack={p.colorTrack}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "progressbars":
      return (
        <ProgressBars
          titulo={p.titulo}
          datos={p.datos}
          sufijo={p.sufijo}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          colorBarras={p.colorBarras}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "noisefx":
      return <NoiseGrain intensidad={p.intensidad ?? 0.35} color={p.color} />;
    case "filmburn":
      return (
        <FilmBurn
          intensidad={p.intensidad ?? 0.75}
          colorCalido={p.colorCalido}
          colorClaro={p.colorClaro}
        />
      );
    case "vignette":
      return <VignettePulse intensidad={p.intensidad ?? 0.7} color={p.color} />;
    case "spotlight":
      return <SpotlightReveal color={p.color} radioFinal={p.radioFinal ?? 80} />;
    case "starfield":
      return (
        <Starfield
          colorFondo={p.colorFondo}
          colorEstrellas={p.colorEstrellas}
          cantidad={p.cantidad ?? 70}
        />
      );
    case "poptext":
      return (
        <PopText
          texto={p.texto}
          color={p.color}
          multicolor={p.multicolor ?? true}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "bouncetext":
      return (
        <BounceText
          texto={p.texto}
          color={p.color}
          colorFondo={p.colorFondo}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "glitchtext":
      return (
        <GlitchTextBlock
          texto={p.texto}
          color={p.color}
          intensidad={p.intensidad ?? 1}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "texthighlight":
      return (
        <TextHighlight
          texto={p.texto}
          palabra={p.palabra}
          color={p.color}
          colorResalte={p.colorResalte}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "logoreveal":
      return (
        <LogoReveal
          src={p.src}
          nombre={p.nombre}
          estilo={p.estilo ?? "fade"}
          colorFondo={p.colorFondo}
          colorTexto={p.colorTexto}
          mostrarNombre={p.mostrarNombre ?? true}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "chaptertitle":
      return (
        <ChapterTitle
          capitulo={p.capitulo}
          titulo={p.titulo}
          subtitulo={p.subtitulo}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          fullBleed={p.fullBleed ?? true}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "alert":
      return (
        <AlertBanner
          texto={p.texto}
          subtitulo={p.subtitulo}
          tipo={p.tipo ?? "info"}
          emoji={p.emoji}
          ancho={p.ancho ?? "full"}
          posicion={p.posicion ?? "top"}
          colorFondo={p.colorFondo}
          colorTexto={p.colorTexto}
          colorBorde={p.colorBorde}
          {...typo}
        />
      );
    case "milestones":
      return (
        <MilestoneTimeline
          titulo={p.titulo}
          hitos={p.hitos}
          activo={p.activo ?? 2}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorTexto={p.colorTexto}
          colorLinea={p.colorLinea}
          colorActivo={p.colorActivo}
          colorInactivo={p.colorInactivo}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "modulecard":
      return (
        <ModuleCard
          numero={p.numero ?? 1}
          totalModulos={p.totalModulos ?? 8}
          titulo={p.titulo}
          subtitulo={p.subtitulo}
          progreso={p.progreso ?? 0}
          items={p.items}
          emoji={p.emoji}
          colorFondo={p.colorFondo}
          colorTitulo={p.colorTitulo}
          colorProgreso={p.colorProgreso}
          colorNumero={p.colorNumero}
          mostrarLista={p.mostrarLista ?? true}
          posicion={p.posicion ?? "center"}
          {...typo}
        />
      );
    case "freeblock":
      return (
        <FreeBlock
          html={p.html}
          editable={p.editable}
          css={p.css}
          texto={p.texto}
          scopeId={String(p.scopeId ?? clip.id)}
          alineacion={p.alineacion ?? "center"}
          fontFamily={p.fontFamily as string | undefined}
          animacion={p.animacion as string | undefined}
          layers={p.layers}
          sinMargen={p.sinMargen === true}
        />
      );
    default:
      return null;
  }
}

function ClipRenderer({ clip, allClips }: { clip: Clip; allClips: Clip[] }) {
  const inner = <ClipRendererInner clip={clip} allClips={allClips} />;
  const extraCss = clip.type === "freeblock"
    ? String(clip.props.customCss ?? "").trim()
    : clipEffectiveCss(clip.props);

  if (extraCss && clip.type !== "freeblock" && !htmlOverrideForRender(clip.type, clip.props)) {
    return (
      <ClipStyleWrapper scopeId={clip.id} customCss={extraCss}>
        {inner}
      </ClipStyleWrapper>
    );
  }

  if (extraCss && clip.type === "freeblock") {
    return (
      <ClipStyleWrapper scopeId={`${clip.id}-extra`} customCss={extraCss}>
        {inner}
      </ClipStyleWrapper>
    );
  }

  return inner;
}

export const DynamicSequence: React.FC<DynamicSequenceProps> = ({ clips, brand }) => {
  const sorted = [...clips].map(normalizeClipProps).sort((a, b) =>
    a.track !== b.track
      ? a.track - b.track
      : (a.zIndex ?? 0) - (b.zIndex ?? 0)
  );
  return (
    <BrandProvider brand={brand}>
    <AbsoluteFill style={{ background: "#000" }}>
      {sorted.map((clip) => (
        <Sequence
          key={clip.id}
          from={clip.startFrame}
          durationInFrames={clip.durationFrames}
          layout="none"
        >
          {(() => {
            const t = getRenderTransform(clip);
            if (t && supportsTransform(clip.type)) {
              return (
                <TransformLayer clip={clip} transform={t}>
                  <ClipRenderer clip={clip} allClips={sorted} />
                </TransformLayer>
              );
            }
            return <ClipRenderer clip={clip} allClips={sorted} />;
          })()}
        </Sequence>
      ))}
    </AbsoluteFill>
    </BrandProvider>
  );
};
