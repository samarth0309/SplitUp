// An Expense document. Also used for settlements (type: 'settle').
// Money is stored in paise (integer) so we never get rounding errors like 0.1 + 0.2.
const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  groupId:     { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
  type:        { type: String, enum: ['expense', 'settle'], default: 'expense' },
  description: { type: String, trim: true, maxlength: 60 },
  amount:      { type: Number, required: true, min: 1 },
  payer:       { type: String, required: true },
  to:          { type: String },                 // only for settlements: who received the money
  split:       [{ type: String }],               // only for expenses: who shares the cost
  date:        { type: Date, default: Date.now }
});

module.exports = mongoose.model('Expense', expenseSchema);   // collection: "expenses"
