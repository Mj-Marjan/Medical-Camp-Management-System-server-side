const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
require('dotenv').config();
const app = express();
const port = process.env.PORT || 3000;
const admin = require("firebase-admin");


app.use(cors());
app.use(express.json());


const decodedKey =Buffer .from(process.env.FB_SERVICE_KEY , 'base64').toString('utf8');

const serviceAccount = JSON.parse(decodedKey);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.kdulezs.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;



// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    app.post('/users', async (req, res) => {
  const user = req.body; // {name, email, photo, role: 'organizer' or 'participant'}
  const usersCollection = client.db("mcmsDB").collection("users");

  const existingUser = await usersCollection.findOne({ email: user.email });

  if (existingUser) {
    return res.send({ message: "User already exists" });
  }

  const result = await usersCollection.insertOne(user);
  res.send(result);
});

   app.get('/users/:email', async (req, res) => {
  const email = req.params.email;
  const usersCollection = client.db("mcmsDB").collection("users");
  const user = await usersCollection.findOne({ email });
  res.send(user); // { name, email, role: "participant" }
});


app.patch('/users/:email', async (req, res) => {
  const email = req.params.email;
  const updatedData = req.body;
  const usersCollection = client.db("mcmsDB").collection("users");

  const result = await usersCollection.updateOne(
    { email },
    { $set: updatedData }
  );

  res.send(result);
});


const campsCollection = client.db("mcmsDB").collection("camps");

// Get all Camps
app.get('/camps', async (req, res) => {
  const  result = await campsCollection.find().toArray();
  res.send(result );
});

// view details card data
app.get('/camps/:id', async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) }
  const result = await campsCollection.findOne(query);
  res.send(result);
});

// AddCamp Data to DB
app.post('/camps', async (req, res) => {
  const newCamp = req.body;
  const result = await campsCollection.insertOne(newCamp);
  res.send(result);
});

// Update Camp by ID
app.put('/camps/:id', async (req, res) => {
  const id = req.params.id;
  const filter = { _id: new ObjectId(id) };
  const options = { upsert: true };
  const updateCamp = req.body; // Assuming req.body contains the updated camp data
  const updateDoc = { $set: updateCamp }; // Assuming req.body contains the updated camp data
  const result = await campsCollection.updateOne(filter, updateDoc, options);
  res.send(result);
 
});

// Delete Camp by ID
app.delete('/camps/:id', async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) }
  const result = await campsCollection.deleteOne(query);
  res.send(result);
});


// manage camps collection


// Get Camps by Organizer Email
app.get("/my-camps", async (req, res) => {
  const email = req.query.email;
  const query = { organizerEmail: email }; // তোমার DB তে ক্যাম্প add করার সময় এই নাম use করো
  const result = await campsCollection.find(query).toArray();
  res.send(result);
});



// registation collection
// Add Registration Data to DB

const registrationCollection = client.db("mcmsDB").collection("registrations");

app.post('/registrations', async (req, res) => {
  const data = req.body;
  const result = await registrationCollection.insertOne(data);
  res.send(result);
});

// GET all registered camps for organizer
app.get("/registrations", async (req, res) => {
  const email = req.query.email;
  console.log("email", email);
  const query = email ? { participantEmail: email } : {};
  const result = await registrationCollection.find(query).toArray();
  res.send(result);
});

app.get('/registrations/:id', async (req, res) => {
  const id = req.params.id;
  const query = { _id: new ObjectId(id) }
  const result = await registrationCollection.findOne(query);
  res.send(result);
});

// Update registration status
app.patch("/registrations/:id", async (req, res) => {
  const id = req.params.id;
  const update = { $set: req.body };
  const result = await registrationCollection.updateOne({ _id: new ObjectId(id) }, update);
  res.send(result);
});



// Delete registration by ID
app.delete("/registrations/:id", async (req, res) => {
  const id = req.params.id;
  const result = await registrationCollection.deleteOne({ _id: new ObjectId(id) });
  res.send(result); // will include deletedCount
});





// Stripe payment integration
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

app.post('/create-payment-intent', async (req, res) => {
  const { fees } = req.body;
  const amount = parseInt(fees * 100); 

  const paymentIntent = await stripe.paymentIntents.create({
    amount,
    currency: 'usd',
    payment_method_types: ['card']
  });

  res.send({ clientSecret: paymentIntent.client_secret });
});



// Payment Info Save
const paymentsCollection = client.db("mcmsDB").collection("payments");

app.post('/payments', async (req, res) => {
  const paymentData = req.body;

  const insertResult = await paymentsCollection.insertOne(paymentData);

  const registrationId = paymentData.registrationId;

  const updateResult = await registrationCollection.updateOne(
    { _id: new ObjectId(registrationId) },
    {
      $set: {
        paymentStatus: "paid",
        transactionId: paymentData.transactionId
      }
    }
  );

  res.send({
    insertedId: insertResult.insertedId,
    modifiedCount: updateResult.modifiedCount
  });
});



const feedbackCollection = client.db("mcmsDB").collection("feedbacks");
// Feedback Collection
app.post("/feedbacks/:id", async (req, res) => {
  const { text, rating, campId, participantName } = req.body;

  // Save feedback
  await feedbackCollection.insertOne({
    registrationId: req.params.id,
    campId,
    participantName,
    text,
    rating,
  });

  // Mark registration as feedbackGiven
  await registrationCollection.updateOne(
    { _id: new ObjectId(req.params.id) },
    { $set: { feedbackGiven: true } }
  );

  res.send({ message: "Feedback submitted" });
});

app.get("/feedbacks", async (req, res) => {
  

  const feedbacks = await feedbackCollection
    .find() 
    .toArray();

  res.send(feedbacks);
});





    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    // console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('Welcome to the Medical Camp Server!');
});

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});