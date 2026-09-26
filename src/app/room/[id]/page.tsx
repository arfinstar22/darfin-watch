import RoomClient from './RoomClient';

export function generateStaticParams() {
  return [{ id: 'demo' }];
}

export default function RoomPage() {
  return <RoomClient />;
}
