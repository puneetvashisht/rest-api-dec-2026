console.log('Starting...');

function doSomething(callback) {

  setTimeout(() => {
    console.log('Doing something...');
    // return "success";
    callback("success");
  }, 5000);

  
}

// const result = doSomething();
// console.log(result);

function calledback(result) {
    console.log(result);
}

doSomething((res)=>console.log(res ));
    

console.log('Done!');