import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";

type Props = {
  onDetected: (value: string) => void;
};

export const BarcodeScanner: React.FC<Props> = ({ onDetected }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const codeReader = new BrowserMultiFormatReader();

    const start = async () => {
      if (!videoRef.current) return;
      try {
        setError(null);
        await codeReader.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result, err) => {
            if (result) {
              onDetected(result.getText());
              setActive(false);
              (codeReader as any).reset?.();
            }
            if (err) {
              // ignore decode errors while scanning
            }
          }
        );
      } catch (e) {
        console.error(e);
        setError("Camera unavailable. Check permissions and try again.");
      }
    };

    start();

    return () => {
      (codeReader as any).reset?.();
    };
  }, [active, onDetected]);

  return (
    <div style={{ marginTop: "0.5rem" }}>
      {!active ? (
        <button className="btn btn-ghost" type="button" onClick={() => setActive(true)}>
          Use camera scanner
        </button>
      ) : (
        <div>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: "100%",
              maxWidth: "420px",
              height: "260px",
              borderRadius: "0.9rem",
              border: "1px solid rgba(55,65,81,0.9)",
              backgroundColor: "#020617",
              objectFit: "cover"
            }}
          />
          {error && (
            <div style={{ marginTop: "0.3rem", fontSize: "0.75rem", color: "#f97316" }}>
              {error}
            </div>
          )}
          <button
            className="btn btn-ghost"
            type="button"
            style={{ marginTop: "0.4rem" }}
            onClick={() => setActive(false)}
          >
            Stop scanner
          </button>
        </div>
      )}
    </div>
  );
};



