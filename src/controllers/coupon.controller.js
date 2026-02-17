import couponService from '../services/coupon.service.js';

async function createCoupon(req, res, next) {
  try {
    const coupon = await couponService.createCoupon(req.body);
    res.status(201).json(coupon);
  } catch (err) {
    next(err);
  }
}

async function validateCoupon(req, res, next) {
  try {
    const result = await couponService.validateCoupon(req.params.code);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export default { createCoupon, validateCoupon };
