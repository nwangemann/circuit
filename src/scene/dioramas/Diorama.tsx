import type { DioramaKind } from '../../content/types.ts';
import { BubbleBox } from './BubbleBox.tsx';
import { Elemental } from './Elemental.tsx';
import { Fore } from './Fore.tsx';
import { Generic } from './Generic.tsx';
import { Raindrop } from './Raindrop.tsx';
import { Solar } from './Solar.tsx';
import { Stellar } from './Stellar.tsx';
import { MODEL } from '../../core/bay.ts';

function Model({ kind, title }: { kind: DioramaKind; title: string }) {
  switch (kind) {
    case 'solar':
      return <Solar />;
    case 'elemental':
      return <Elemental />;
    case 'bubble-box':
      return <BubbleBox />;
    case 'raindrop':
      return <Raindrop />;
    case 'stellar':
      return <Stellar />;
    case 'fore':
      return <Fore />;
    case 'generic':
      return <Generic title={title} />;
  }
}

/** The small model a bay shows for its project, standing on the plinth. */
export function Diorama({ kind, title }: { kind: DioramaKind; title: string }) {
  return (
    <group scale={MODEL.scale}>
      <Model kind={kind} title={title} />
    </group>
  );
}
