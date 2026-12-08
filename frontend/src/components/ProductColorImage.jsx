import { useState } from 'react';
import { catalogProductColorImage } from '../catalog/productImages.js';
import { productImage } from '../catalog/presentation.js';

// A new keyed instance owns each selection. Events from an old image cannot
// replace the source or fallback state of a more recently selected color.
export function ProductColorImage(props) {
  return <SelectedImage key={JSON.stringify([props.sku, props.color, props.path])} {...props} />;
}

function SelectedImage({ sku, color, path, name, caption = false, ...props }) {
  const image = catalogProductColorImage(sku, color);
  const candidates = [
    { src: image?.src, color: image?.color },
    { src: image?.mainSrc, color: image?.mainColor },
    ...(!image ? [{ src: productImage(path), color: null }] : []),
    { src: '/product-placeholder.svg', color: null },
  ].filter(entry => entry.src);
  const sources = candidates.filter((entry, index) => candidates.findIndex(other => other.src === entry.src) === index);
  const [attempt, setAttempt] = useState(0), [failed, setFailed] = useState(false);
  const represented = sources[attempt].color;
  const mismatch = Boolean(color) && (!image?.exact || represented !== color || failed);
  return <span className="variant-product-image">
    {!failed ? <img {...props} src={sources[attempt].src}
      alt={`Imagem ilustrativa de ${name}${represented ? `, cor ${represented}` : ''}${mismatch ? '; pode não representar a cor selecionada' : ''}`}
      onError={() => { if (attempt + 1 < sources.length) setAttempt(attempt + 1); else setFailed(true); }} /> :
      <span className="variant-image-unavailable" role="img" aria-label={`Imagem indisponível de ${name}`}>Imagem indisponível</span>}
    {(caption || mismatch) && <span className="variant-image-note" role={mismatch ? 'status' : undefined}>
      {mismatch ? 'Imagem ilustrativa: pode não representar a cor selecionada.' : 'Imagem ilustrativa'}
    </span>}
  </span>;
}
