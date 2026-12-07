import { Text, RoundedBox } from '@react-three/drei';

export const DepartmentRoom = ({ position, size, floorColor, borderColor, title, desks = [] }: any) => {
  const [w, d] = size;
  const wallHeight = 0.55;

  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={floorColor} />
      </mesh>
      <mesh position={[0, wallHeight / 2, -d / 2]} receiveShadow castShadow>
        <boxGeometry args={[w, wallHeight, 0.12]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[-w / 2, wallHeight / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.12, wallHeight, d]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[w / 2, wallHeight / 2, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.12, wallHeight, d]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[-w / 2 + 1.3, 0.03, -d / 2 + 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.3, 0.42]} />
        <meshBasicMaterial color={borderColor} />
      </mesh>
      <Text position={[-w / 2 + 1.3, 0.04, -d / 2 + 0.35]} rotation={[-Math.PI / 2, 0, 0]} fontSize={0.2} color="#ffffff" fontWeight="bold">
        {title}
      </Text>

      {desks.map((deskPos: [number, number], idx: number) => (
        <group key={idx} position={[deskPos[0], 0, deskPos[1]]}>
          <RoundedBox args={[1.4, 0.08, 0.7]} radius={0.02} position={[0, 0.55, 0]} castShadow>
            <meshStandardMaterial color="#cbd5e1" />
          </RoundedBox>
          <mesh position={[-0.6, 0.27, 0]}><boxGeometry args={[0.06, 0.54, 0.6]} /><meshStandardMaterial color="#475569" /></mesh>
          <mesh position={[0.6, 0.27, 0]}><boxGeometry args={[0.06, 0.54, 0.6]} /><meshStandardMaterial color="#475569" /></mesh>
          <mesh position={[0, 0.78, -0.15]} castShadow><boxGeometry args={[0.65, 0.38, 0.04]} /><meshStandardMaterial color="#0f172a" /></mesh>
          <mesh position={[0, 0.78, -0.125]}><planeGeometry args={[0.58, 0.31]} /><meshBasicMaterial color="#38bdf8" /></mesh>
        </group>
      ))}
    </group>
  );
};