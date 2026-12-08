require('dotenv').config();
const app = require('./src/app');
const connectDB = require('./src/config/db');
const User = require('./src/models/User');
const localUserStore = require('./src/utils/localUserStore');

const PORT = Number(process.env.PORT) || 5001;
const HOST = process.env.HOST || '0.0.0.0';

const seedMongoDemoUser = async () => {
  const existing = await User.findOne({
    $or: [
      { email: localUserStore.DEMO_USER.email },
      { username: localUserStore.DEMO_USER.username },
    ],
  });
  if (!existing) {
    await User.create(localUserStore.DEMO_USER);
    console.log('Seeded demo user in MongoDB (kush@gmail.com / 12345678)');
  }
};

const start = async () => {
  const mongoReady = await connectDB();
  await localUserStore.ensureDemoUser();

  if (mongoReady) {
    try {
      await seedMongoDemoUser();
    } catch (error) {
      console.warn(`Could not seed MongoDB demo user: ${error.message}`);
    }
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://127.0.0.1:${PORT}`);
    console.log(`Auth store: ${mongoReady ? 'MongoDB' : 'local file (no MongoDB needed)'}`);
  }).on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Stop the other process, or set PORT in backend/.env`);
    } else {
      console.error(error);
    }
    process.exit(1);
  });
};

start();
