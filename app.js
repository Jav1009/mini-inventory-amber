require ('dotenv').config();
const express = require('express');

const authRoutes = require('./routes/authRoutes');
const itemRoutes = require('./routes/itemRoutes');
const userRoutes = require('./routes/userRoutes');

const {notFound, errorHandler} = require('./middlewares/errorMiddleware');

const app = express();

app.use(express.json());

app.get('/api/health', (req, res) => {
    res.json({status: "success", message: "API is up and running", data: null});
});

app.use('/api/auth', authRoutes);
// app.use('/api/items', itemRoutes);
// app.use('/api/users', userRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 3500
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));