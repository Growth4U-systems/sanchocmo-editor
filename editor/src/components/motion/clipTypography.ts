/** Extrae props tipográficas del clip para pasarlas a componentes motion */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function clipTypography(p: Record<string, any>) {
  return {
    escalaTipografia: p.escalaTipografia as number | undefined,
    fontSize: p.fontSize as number | undefined,
    fontSizeSecundario: p.fontSizeSecundario as number | undefined,
    fontSizeBoton: p.fontSizeBoton as number | undefined,
    iconSize: p.iconSize as number | undefined,
    alturaBarra: p.alturaBarra as number | undefined,
    fontFamily: p.fontFamily as string | undefined,
  };
}
