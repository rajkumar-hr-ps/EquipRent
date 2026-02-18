import * as couponService from '../services/coupon.service.js';

export const createCoupon = async (req, res) => {
  const coupon = await couponService.createCoupon(req.body);
  res.status(201).json(coupon);
};

export const validateCoupon = async (req, res) => {
  const result = await couponService.validateCoupon(req.params.code);
  res.status(200).json(result);
};
