/** Section addresses that are already out in the world and now belong to the section around them. */
export default function Anchors({ ids }: { ids: string[] }) {
  return <>{ids.map((id) => <span key={id} id={id} className="anchor" />)}</>
}
