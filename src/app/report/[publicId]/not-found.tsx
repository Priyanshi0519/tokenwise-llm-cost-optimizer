export default function ReportNotFound() {
  return (
    <div className="calc-intro space-y-3">
      <h1 className="section-title">Report not found</h1>
      <p className="section-intro">Check that you have the complete report link or create a new estimate.</p>
      <a className="action action-primary" href="/calculator">Back to calculator</a>
    </div>
  );
}
