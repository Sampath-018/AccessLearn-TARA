// A single, scalable identity for the header, footer and Studio toolbar.
// The adjacent visible wordmark supplies the accessible name.
export default function BrandMark() {
  return (
    <img
      className="accesslearn-mark"
      src={`${import.meta.env.BASE_URL}accesslearn-mark.svg`}
      alt=""
      aria-hidden="true"
      width="40"
      height="40"
    />
  )
}
