import Link from "next/link";
export default function NotFound() {
  return (
    <main className="container empty">
      <span className="eyebrow">٤٠٤</span>
      <h1 className="section-title">يبدو أن هذه الصفحة ابتعدت قليلًا</h1>
      <p>يمكنكِ العودة للمجموعة ومتابعة التسوق.</p>
      <Link className="btn btn-primary" href="/">
        العودة للرئيسية
      </Link>
    </main>
  );
}
