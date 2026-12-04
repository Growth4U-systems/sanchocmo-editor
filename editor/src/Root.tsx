import { Composition } from "remotion";
import { z } from "zod";
import { BrandIntro, introSchema } from "./components/brand/BrandIntro";
import { BrandOutro, outroSchema } from "./components/brand/BrandOutro";
import { TituloAnimado } from "./components/motion/TituloAnimado";
import { LowerThird } from "./components/motion/LowerThird";
import { TextOverlay } from "./components/motion/TextOverlay";
import { TypewriterText } from "./components/motion/TypewriterText";
import { CountUp } from "./components/motion/CountUp";
import { ImageOverlay } from "./components/motion/ImageOverlay";
import { ColorBackground } from "./components/motion/ColorBackground";
import { AudioTrack } from "./components/motion/AudioTrack";
import { DynamicSequence } from "./compositions/DynamicSequence";
import "./index.css";

const FPS = 30;

const tituloSchema = z.object({
  titulo: z.string().describe("Texto del título principal"),
  subtitulo: z.string().describe("Subtítulo o descripción"),
  posicion: z.enum(["top", "center", "bottom"]).describe("Posición vertical en pantalla"),
  tema: z.enum(["dark", "light"]).describe("Tema oscuro o claro"),
});

const lowerThirdSchema = z.object({
  nombre: z.string().describe("Nombre del ponente"),
  cargo: z.string().describe("Cargo o descripción"),
});

const textOverlaySchema = z.object({
  texto: z.string().describe("Texto completo del overlay"),
  palabraDestacada: z.string().describe("Palabra en lima (debe aparecer en el texto)"),
  posicion: z.enum(["top", "center", "bottom"]).describe("Posición vertical"),
});

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* ── COMPONENTES DE MARCA ── */}
      <Composition
        id="BrandIntro"
        component={BrandIntro}
        schema={introSchema}
        calculateMetadata={() => ({ durationInFrames: 90 })}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{ mostrarTagline: true }}
      />

      <Composition
        id="BrandOutro"
        component={BrandOutro}
        schema={outroSchema}
        calculateMetadata={() => ({ durationInFrames: 120 })}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          urlWeb: "tumarca.com",
          textoCta: "Únete a la escuela",
        }}
      />

      {/* ── MOTION GRAPHICS ── */}
      <Composition
        id="TituloAnimado"
        component={({ titulo, subtitulo, posicion, tema }: z.infer<typeof tituloSchema>) => (
          <TituloAnimado title={titulo} subtitle={subtitulo} position={posicion} colorScheme={tema} />
        )}
        schema={tituloSchema}
        calculateMetadata={() => ({ durationInFrames: 120 })}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          titulo: "Módulo 1 · Introducción",
          subtitulo: "Aprende a crear funnels de ventas",
          posicion: "center",
          tema: "dark",
        }}
      />

      <Composition
        id="LowerThird"
        component={({ nombre, cargo }: z.infer<typeof lowerThirdSchema>) => (
          <LowerThird name={nombre} role={cargo} />
        )}
        schema={lowerThirdSchema}
        calculateMetadata={() => ({ durationInFrames: 120 })}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          nombre: "Nombre Apellido",
          cargo: "Fundador · Tu Marca",
        }}
      />

      <Composition
        id="TextOverlay"
        component={({ texto, palabraDestacada, posicion }: z.infer<typeof textOverlaySchema>) => (
          <TextOverlay text={texto} accentWord={palabraDestacada} posicion={posicion} />
        )}
        schema={textOverlaySchema}
        calculateMetadata={() => ({ durationInFrames: 80 })}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          texto: "El 80% del éxito viene de aparecer",
          palabraDestacada: "aparecer",
          posicion: "center",
        }}
      />

      <Composition
        id="TypewriterText"
        component={TypewriterText}
        durationInFrames={120}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          text: "Crecemos juntos, aprendemos juntos.",
          fontSize: 64,
          showCursor: true,
        }}
      />

      <Composition
        id="CountUp"
        component={CountUp}
        durationInFrames={90}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          from: 0,
          to: 10000,
          suffix: "+",
          label: "Clientes satisfechos",
        }}
      />

      <Composition
        id="ImageOverlay"
        component={ImageOverlay}
        durationInFrames={90}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          src: "",
          opacidad: 1,
          animacion: "fade",
          objectFit: "contain",
        }}
      />

      <Composition
        id="ColorBackground"
        component={ColorBackground}
        durationInFrames={90}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{}}
      />

      <Composition
        id="AudioTrack"
        component={AudioTrack}
        durationInFrames={300}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          src: "",
          volume: 1,
          startFrom: 0,
          fadeIn: 0,
          fadeOut: 0,
        }}
      />

      {/* ── EDITOR DINÁMICO ── */}
      <Composition
        id="DynamicSequence"
        component={DynamicSequence}
        calculateMetadata={({ props }) => ({ durationInFrames: props.totalFrames ?? 300 })}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          clips: [],
          totalFrames: 300,
        }}
      />
    </>
  );
};
