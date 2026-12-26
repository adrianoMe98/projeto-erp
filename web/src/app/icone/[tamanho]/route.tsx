import { ImageResponse } from "next/og";

export function generateStaticParams() {
  return [{ tamanho: "192" }, { tamanho: "512" }];
}

export async function GET(
  _: Request,
  { params }: { params: Promise<{ tamanho: string }> },
) {
  const { tamanho } = await params;
  if (tamanho !== "192" && tamanho !== "512")
    return new Response(null, { status: 404 });
  const largura = Number(tamanho);
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        background: "#4f46e5",
        color: "#fff",
        fontSize: largura * 0.34,
        fontWeight: 700,
        letterSpacing: -largura * 0.016,
      }}
    >
      ERP
    </div>,
    { width: largura, height: largura },
  );
}
