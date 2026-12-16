console.log('Starting...');

function doSomething() {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
    console.log('Doing something...');
    //  "success";
    resolve("success");
  }, 0);
  })
}

// const result = doSomething();
// console.log(result);

// fetch('https://jsonplaceholder.typicode.com/todos/1')
// .then((response) => response.json())
// .then((data) => console.log(data))
// .catch((error) => console.log(error));

// doSomething()
// .then((result) => {
//     console.log(result);
// })
// .catch((error) => {
//     console.log(error);
// })
async function asyncCall() {
    try {
        const result = await doSomething();
        console.log(result);
    } catch (error) {
        console.log(error);
    }
}

asyncCall();
    

console.log('Done!');