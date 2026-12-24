import Demo from './Demo';
import { currentAgreement } from '@/lib/agreement';

// The demo shows the same agreement version a new signer would get right now.
export default function DemoPage() {
  return <Demo current={currentAgreement({ respondent: 'SAMPLE OWNER LLC', amount: 5625, feePct: 15, code: 'DEMO' })} />;
}
