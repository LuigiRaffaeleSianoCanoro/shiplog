"use client";

import { useEffect, useState } from "react";

/**
 * The still PNG is absent from the server HTML. With both images in the tree, Next
 * preloads the PNG on every visit even though the stylesheet hides it unless the
 * reader asked for reduced motion. That preference swaps the image in after hydration.
 * The stylesheet already hides the loop immediately, so nothing animates in between.
 */
export function Mascot() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduce(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  return (
    <div className="mascot" aria-hidden="true">
      {reduce ? (
        <img className="still" src="/brand/mascot-still.png" alt="" width={640} height={640} />
      ) : (
        <img className="loop" src="/brand/mascot-loop.webp" alt="" width={640} height={640} fetchPriority="low" decoding="async" />
      )}
    </div>
  );
}
