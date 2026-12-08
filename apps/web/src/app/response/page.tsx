import ResponseIntakeForm from '@/components/ResponseIntakeForm'

export const metadata = {
  title: 'Urgent help',
}

export default function ResponsePage() {
  return (
    <main>
      <section className="hero reveal">
        <p className="kicker">Urgent help · for harms that cannot wait</p>
        <h1>Help today, when waiting could make it worse</h1>
        <div className="emergency-box">
          <p>
            In immediate danger? Call <a href="tel:112">112</a>.
          </p>
          <p>
            Need a free government lawyer? Call the NALSA legal aid helpline on <a href="tel:15100">15100</a>.
          </p>
        </div>
        <p className="lede">
          Some harms do not wait for a fundraising cycle: an eviction set for tomorrow, a demolition, a person held
          without cause. Our response fund lets volunteer lawyers act quickly, with the money already in place.
        </p>
        <div className="do-now">
          <h2>Do this now, if it is safe</h2>
          <ul>
            <li>Keep any notice or paper you were given. Photograph it.</li>
            <li>Write down the names and designations of the officials involved.</li>
            <li>Note the date, time and place.</li>
            <li>Do not sign anything you do not understand.</li>
          </ul>
        </div>
      </section>

      <div className="section-head reveal d1">
        <h2>Tell us what is happening</h2>
        <span className="line" />
      </div>
      <div className="narrow">
        <p className="section-lede reveal">
          Say what is scheduled, where, and by when, as plainly as you can. You do not need legal language, and you
          do not need to be the person directly affected. You can speak for them.
        </p>
        <div className="reveal d1">
          <ResponseIntakeForm />
        </div>
      </div>
    </main>
  )
}
