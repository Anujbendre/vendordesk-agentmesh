// Offer the GST rate slabs accepted by the policy-check endpoint.
const GST_RATE_OPTIONS = [0, 5, 12, 18, 28]

// Collect the procurement request and optional summary-generation key.
export default function RequirementForm({
  values,
  onChange,
  onSubmit,
  isRunning,
}) {
  // Update only the field that changed in the form.
  function handleChange(event) {
    const fieldName = event.target.name
    const fieldValue = event.target.value
    onChange({
      ...values,
      [fieldName]: fieldValue,
    })
  }

  // Convert the form values to the request shape expected by the agent runner.
  function handleSubmit(event) {
    event.preventDefault()

    const requirement = {
      item: values.item.trim(),
      quantity: Number(values.quantity),
      budget: Number(values.budget),
      deadline_days: Number(values.deadlineDays),
      gst_rate_percent: Number(values.gstRate),
    }

    onSubmit(requirement, values.llmApiKey.trim())
  }

  return (
    <section className="panel requirement-panel" aria-labelledby="requirement-title">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">01 / Procurement brief</p>
          <h2 id="requirement-title">Set your requirement</h2>
        </div>
        <span className="step-count">5 fields + key</span>
      </div>

      <form className="requirement-form" onSubmit={handleSubmit}>
        <label className="form-field form-field-wide">
          <span>Item name</span>
          <input
            name="item"
            type="text"
            value={values.item}
            onChange={handleChange}
            placeholder="e.g. Office chairs"
            required
          />
        </label>

        <label className="form-field">
          <span>Quantity</span>
          <input
            name="quantity"
            type="number"
            min="1"
            step="1"
            value={values.quantity}
            onChange={handleChange}
            required
          />
        </label>

        <label className="form-field">
          <span>Budget <small>INR</small></span>
          <div className="input-with-prefix">
            <span aria-hidden="true">₹</span>
            <input
              name="budget"
              type="number"
              min="1"
              step="0.01"
              value={values.budget}
              onChange={handleChange}
              required
            />
          </div>
        </label>

        <label className="form-field">
          <span>Deadline <small>days</small></span>
          <input
            name="deadlineDays"
            type="number"
            min="1"
            step="1"
            value={values.deadlineDays}
            onChange={handleChange}
            required
          />
        </label>

        <label className="form-field">
          <span>GST rate</span>
          <select
            name="gstRate"
            value={values.gstRate}
            onChange={handleChange}
          >
            {GST_RATE_OPTIONS.map((rate) => (
              <option key={rate} value={rate}>
                {rate}%
              </option>
            ))}
          </select>
        </label>

        <label className="form-field form-field-wide">
          <span>LLM API key <small>optional</small></span>
          <input
            name="llmApiKey"
            type="text"
            value={values.llmApiKey}
            onChange={handleChange}
            placeholder="Leave blank to use the rule-based summary"
            autoComplete="off"
          />
          <span className="field-note">
            The procurement demo works without a key.
          </span>
        </label>

        <button
          className="primary-button form-field-wide"
          type="submit"
          disabled={isRunning}
        >
          {isRunning ? 'Agents are working...' : 'Run procurement workflow'}
          <span aria-hidden="true">↗</span>
        </button>
      </form>

      <div className="form-footnote">
        <span className="live-dot" aria-hidden="true" />
        Supplier quotes are compared with your budget and deadline.
      </div>
    </section>
  )
}
